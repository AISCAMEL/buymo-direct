import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MemoryCoreStore } from '../lib/ops-core/store';
import * as S from '../lib/ops-core/service';
import { seedPartners } from '../lib/ops-core/seed';
import { snapshot, ADMIN_METHODS, applyFromArgs } from '../lib/ops-core/rpc';
import { mergeSettings, notifyMode, undecided } from '../lib/ops-core/config';

function ctx(t0 = '2026-12-18T01:00:00Z') {
  let t = new Date(t0).getTime();
  const store = new MemoryCoreStore();
  const c: S.Ctx = { store, now: () => new Date((t += 60_000)), actor: 'テスト担当', mode: 'test' };
  return { c, store };
}
const kaitori = (o: Partial<S.ApplyInput> = {}): S.ApplyInput => ({ kind: 'kaitori', name: '山田（テスト）', phone: '090-0000-0001', email: 't1@example.com', vehicle: { maker: 'トヨタ', model: 'アクア', year: 2018, mileage_km: 60000 }, ...o });
const omakase = (o: Partial<S.ApplyInput> = {}): S.ApplyInput => ({ ...kaitori(), kind: 'omakase', detail: { timing: '3か月以内' }, ...o });

test('査定申込 → 申込管理に保存 → 状態変更 → 通知（テストモードは送らずに記録）', async () => {
  const { c, store } = ctx();
  const r = await S.submitApplication(c, kaitori());
  assert.ok(r.ok);
  const app = r.ok ? r.app : null!;
  assert.equal(app.status, 'new');
  assert.equal((await store.list('ops_notifications')).length, 2, 'お客様メール＋社内');
  await assert.rejects(S.setApplicationStatus(c, app.id, 'completed'), /進められません/);
  await S.setApplicationStatus(c, app.id, 'contacted', '電話した');
  await S.setApplicationStatus(c, app.id, 'appraising');
  await S.setApplicationStatus(c, app.id, 'quoted');
  const ev = await store.list('ops_application_events', { application_id: app.id });
  assert.equal(ev.length, 4);
  const res = await S.dispatch(c);
  assert.equal(res.sent, 0, 'テストモードでは送らない');
  const ns = await store.list('ops_notifications');
  assert.ok(ns.every((n) => n.status === 'test' || n.status === 'skipped'));
  assert.equal(ns.filter((n) => n.template === 'status').length, 0, '買取査定の状況は、査定の画面から知らせるのでここでは作らない');
  // 同じ通知は2回作らない
  assert.equal((await S.dispatch(c)).test, 0);
  for (const n of ns) assert.ok(!/AI|本部|\d[\d,]*円/.test(n.subject + n.body), n.subject);
});

test('通知は本番だけ既定で送る／Preview・開発は設定に関係なく送らない／本番も止められる', () => {
  assert.equal(notifyMode({ VERCEL_ENV: 'production' }), 'live');
  assert.equal(notifyMode({ VERCEL_ENV: 'production', OPS_NOTIFY_MODE: 'live' }), 'live');
  for (const v of ['test', 'off', 'TEST', 'false']) assert.equal(notifyMode({ VERCEL_ENV: 'production', OPS_NOTIFY_MODE: v }), 'test');
  for (const e of ['preview', 'development', undefined]) assert.equal(notifyMode({ VERCEL_ENV: e, OPS_NOTIFY_MODE: 'live' }), 'test');
});

function liveOf(c: S.Ctx, result: { ok: boolean; error?: string } = { ok: true }) {
  const sent: string[] = [];
  const live: S.Ctx = { ...c, mode: 'live', transport: { async send(n) { sent.push(`${n.template}:${n.channel}`); await new Promise((r) => setTimeout(r, 5)); return result; } } };
  return { live, sent };
}

test('本番：受付の通知は送らず（既存の仕組みが送る）、状況の変更だけその場で1回送る', async () => {
  const { c } = ctx();
  const { live, sent } = liveOf(c);
  const a = await S.submitApplication({ ...live, intakeHandled: true }, omakase());
  const id = a.ok ? a.app.id : '';
  assert.ok((await c.store.list('ops_notifications')).every((n) => n.status === 'skipped' && n.last_error === '既存の受付の仕組みで送信'));
  await ADMIN_METHODS.setApplicationStatus(live, { id, to: 'reviewing' });
  assert.deepEqual(sent, ['status:email']);
  await ADMIN_METHODS.dispatch(live, {});
  await ADMIN_METHODS.setApplicationStatus(live, { id, to: 'preparing' });
  assert.equal(sent.length, 1, '社内だけの状況は送らない・再処理でも二重に送らない');
  assert.equal((await c.store.list('ops_notifications', { status: 'sent' })).length, 1);
});

test('本番：同時に処理しても1回だけ・ほかの申込の分は送らない・古い送信待ちは送らない・失敗は記録', async () => {
  const { c } = ctx();
  const { live, sent } = liveOf(c);
  const mk = async () => { const a = await S.submitApplication({ ...live, intakeHandled: true }, omakase()); const id = a.ok ? a.app.id : ''; await S.setApplicationStatus(live, id, 'reviewing'); return id; };
  const one = await mk(); await mk();
  await Promise.all([S.dispatch(live, one), S.dispatch(live, one), S.dispatch(live, one)]);
  assert.equal(sent.length, 1);
  const later: S.Ctx = { ...live, now: () => new Date('2026-12-20T01:00:00Z') };
  assert.equal((await S.dispatch(later)).skipped, 1);
  assert.equal(sent.length, 1);
  const bad = liveOf(c, { ok: false, error: 'Resend 422' });
  const three = await mk();
  const app = await S.dispatch(bad.live, three);
  assert.equal(app.failed, 1);
  assert.equal((await c.store.list('ops_notifications', { ref_id: three, status: 'failed' }))[0].last_error, 'Resend 422');
});

test('live でもテストデータ（is_test）は送らない／宛先なしは送らない', async () => {
  const { c } = ctx();
  const sent: string[] = [];
  const live: S.Ctx = { ...c, mode: 'live', transport: { async send(n) { sent.push(n.id); return { ok: true }; } } };
  await S.submitApplication(live, kaitori({ is_test: true }));
  await S.submitApplication(live, kaitori({ email: '', phone: '090-1111-2222', name: '電話のみ' }));
  const r = await S.dispatch(live);
  assert.equal(r.test, 2);
  assert.equal(r.skipped, 1);
  assert.equal(r.sent, 1, '社内通知だけ送る');
});

test('おまかせ出品：専用の申込と状態（通常の査定と分かれている）', async () => {
  const { c } = ctx();
  const bad = await S.submitApplication(c, { ...kaitori(), kind: 'omakase' });
  assert.equal(bad.ok, false, '売りたい時期が必要');
  const r = await S.submitApplication(c, { ...kaitori(), kind: 'omakase', detail: { timing: '3か月以内' } });
  assert.ok(r.ok);
  const id = r.ok ? r.app.id : '';
  for (const s of ['reviewing', 'preparing', 'listed', 'sold', 'completed'] as const) await S.setApplicationStatus(c, id, s);
  await assert.rejects(S.setApplicationStatus(c, id, 'quoted' as never));
});

test('区分は事実（審査・契約・直営・個人）から判定し、権限が変わる', async () => {
  const { c } = ctx();
  const p = await seedPartners(c);
  const cls = async (id: string) => (await S.partnerClass(c, id)).cls;
  assert.equal(await cls(p.listing.id), 'listing');
  assert.equal(await cls(p.fc.id), 'franchise');
  assert.equal(await cls(p.direct.id), 'direct');
  assert.equal(await cls(p.person.id), 'individual');
  assert.equal(await cls(p.pending.id), 'registered');
  await S.setScreening(c, p.listing.id, 'suspended', '未払い');
  assert.deepEqual((await S.partnerClass(c, p.listing.id)).perms, [], '停止中は権限なし');
});

test('問い合わせ課金台帳：冪等・重複・取消・月次・CSV・単価未確定', async () => {
  const { c, store } = ctx();
  const p = await seedPartners(c);
  const a1 = await S.submitApplication(c, kaitori());
  const a2 = await S.submitApplication(c, kaitori({ name: '同じ人', email: 't1@example.com', phone: '' }));
  const a3 = await S.submitApplication(c, kaitori({ name: '別の人', phone: '080-1234-5678', email: 'x@example.com' }));
  const ids = [a1, a2, a3].map((x) => (x.ok ? x.app.id : ''));
  const r1 = await S.sendToPartner(c, ids[0], p.listing.id);
  const again = await S.sendToPartner(c, ids[0], p.listing.id);
  assert.equal(again.entry?.id, r1.entry?.id, '同じ問い合わせは1回だけ');
  const r2 = await S.sendToPartner(c, ids[1], p.listing.id);
  assert.equal(r2.entry?.kind, 'excluded', '重複は課金なし');
  await S.sendToPartner(c, ids[2], p.listing.id);
  const fc = await S.sendToPartner(c, ids[2], p.fc.id);
  assert.equal(fc.entry, null, '加盟店は成果課金の台帳に載らない');
  await assert.rejects(S.sendToPartner(c, ids[2], p.pending.id), /受けられません/);
  const month = S.monthOf(c.now());
  let m = await S.monthlySummary(c, month);
  assert.equal(m[0].charges, 2);
  assert.equal(m[0].amount, null, '単価未確定は金額も未確定');
  await S.adjust(c, r1.entry!.id, 'お客様の連絡先が不通');
  await assert.rejects(S.adjust(c, r1.entry!.id, '二重'), /取消済み/);
  await S.saveSettings(c, { inquiry_unit_price: '1000' });
  assert.equal(await S.applyUnitPrice(c, month), 3);
  m = await S.monthlySummary(c, month);
  assert.equal(m[0].net_count, 1);
  assert.equal(m[0].amount, 1000);
  const csv = await S.ledgerCsv(c, month);
  assert.ok(csv.startsWith('\uFEFF記録日時'));
  assert.equal(csv.split('\r\n').length, 5);
  // 単価を変えても過去の記録は変わらない
  await S.saveSettings(c, { inquiry_unit_price: '2000' });
  assert.equal((await store.list('ops_ledger', { kind: 'charge' }))[0].amount, 1000);
});

test('会計：台帳から仕訳相当・月次合計・CSV（単価未確定は仕訳に出さない）', async () => {
  const { c } = ctx();
  const p = await seedPartners(c);
  const a = await S.submitApplication(c, kaitori());
  const e = await S.sendToPartner(c, a.ok ? a.app.id : '', p.listing.id);
  const month = S.monthOf(c.now());
  assert.equal((await S.journal(c, month)).unpriced, 1);
  await S.saveSettings(c, { inquiry_unit_price: '1000' });
  await S.applyUnitPrice(c, month);
  await S.adjust(c, e.entry!.id, '返金相当');
  const j = await S.journal(c, month);
  assert.equal(j.lines.length, 2);
  assert.deepEqual(j.totals, { net: 0, tax: 0, gross: 0 });
  assert.equal(j.lines[0].tax, 100);
  assert.match(await S.journalCsv(c, month), /売掛金/);
});

test('契約：差し替え可能な署名方式・状態・履歴・書面のハッシュ', async () => {
  const { c, store } = ctx();
  const p = await S.createPartner(c, { name: '店', kind: 'shop' });
  const k = await S.createContract(c, { type: 'listing_fee_consent', party_type: 'partner', party_id: p.id });
  assert.equal(k.provider, 'manual');
  await assert.rejects(S.markSigned(c, k.id, { name: 'a.pdf', sha256: 'f'.repeat(64), path: 'x' }), /この操作はできません/);
  await S.sendContract(c, k.id);
  await assert.rejects(S.markSigned(c, k.id, { name: 'a.pdf', sha256: 'zz', path: 'x' }), /ハッシュ/);
  const s = await S.markSigned(c, k.id, { name: 'a.pdf', sha256: 'f'.repeat(64), path: 'ops-contracts/a.pdf' });
  assert.equal(s.status, 'signed');
  assert.equal((await store.list('ops_contract_events', { contract_id: k.id })).length, 3);
  await assert.rejects(S.cancelContract(c, k.id, 'x'));
  // 審査通過＋同意で掲載店に
  assert.equal((await S.partnerClass(c, p.id)).cls, 'registered');
  await S.setScreening(c, p.id, 'approved');
  assert.equal((await S.partnerClass(c, p.id)).cls, 'listing');
});

test('口コミ：完了した取引だけ・審査・公開/非公開・返信1回', async () => {
  const { c } = ctx();
  const p = await seedPartners(c);
  const a = await S.submitApplication(c, kaitori());
  const id = a.ok ? a.app.id : '';
  await S.sendToPartner(c, id, p.direct.id);
  await assert.rejects(S.submitReview(c, { application_id: id, rating: 5, body: 'とても丁寧でした。ありがとうございました。', author_name: 'Y' }), /完了/);
  for (const s of ['contacted', 'appraising', 'quoted', 'contracted', 'completed'] as const) await S.setApplicationStatus(c, id, s);
  const r = await S.submitReview(c, { application_id: id, rating: 5, body: '連絡は 090-1234-5678 まで', author_name: 'Y' });
  assert.equal(r.status, 'pending');
  assert.ok(r.flags.includes('電話番号を含む'));
  assert.equal((await S.publicReviews(c, p.direct.id)).length, 0, '審査前は出さない');
  await assert.rejects(S.moderateReview(c, r.id, 'hidden', ''), /理由/);
  await S.moderateReview(c, r.id, 'published', '');
  assert.equal((await S.publicReviews(c, p.direct.id)).length, 1);
  await S.replyReview(c, r.id, 'ありがとうございました');
  await assert.rejects(S.replyReview(c, r.id, '2回目'), /1回/);
  await assert.rejects(S.submitReview(c, { application_id: id, rating: 4, body: 'もう一度書きます。よろしく。', author_name: 'Y' }), /投稿済み/);
});

test('設定：未確定は null のまま・壊れた値は既定・未確定の一覧', () => {
  const s = mergeSettings({ inquiry_unit_price: null, tax_rate: 5 as never, duplicate_days: -1 });
  assert.equal(s.inquiry_unit_price, null);
  assert.equal(s.tax_rate, 0.1);
  assert.equal(s.duplicate_days, 30);
  assert.ok(undecided(s).some((u) => u.key === 'inquiry_unit_price'));
  assert.ok(!undecided(s).some((u) => u.key === 'contract_provider')); // BUYMOの電子契約に決定済み
});

test('画面の操作（rpc）で一通り通る', async () => {
  const { c } = ctx();
  const p = await seedPartners(c);
  const a = await applyFromArgs(c, { kind: 'omakase', name: '佐藤', email: 's@example.com', maker: 'ホンダ', model: 'フィット', timing: '3か月以内' });
  assert.ok(a.ok);
  await ADMIN_METHODS.sendToPartner(c, { id: a.ok ? a.app.id : '', partnerId: p.listing.id });
  await ADMIN_METHODS.dispatch(c, {});
  const s = await snapshot(c, S.monthOf(c.now()));
  assert.equal(s.applications.length, 1);
  assert.equal(s.partners.find((x) => x.id === p.fc.id)?.cls, 'franchise');
  assert.equal(s.monthly.length, 1);
  assert.ok(s.undecided.length >= 4);
});

test('マイグレーション：新しいテーブルだけ・RLS・戻しがある', () => {
  const sql = readFileSync('supabase/migrations/20240810_ops_core.sql', 'utf8');
  const body = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').toLowerCase();
  assert.ok(!/\bdrop\b|\btruncate\b|\bdelete from\b|alter table public\.(?!ops_)/.test(body));
  const created = [...body.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1]);
  assert.ok(created.every((t) => t.startsWith('ops_')));
  for (const t of created) assert.ok(body.includes(`alter table public.${t} enable row level security`), t);
  const rb = readFileSync('docs/setup/2026-12-18_ops_core.rollback.sql', 'utf8');
  for (const t of created) assert.ok(rb.includes(`drop table if exists public.${t};`), t);
});

test('送り直し：10分以内のまったく同じ申込は1件にまとめ、違う内容・時間が経ったものは別の申込にする', async () => {
  const { c } = ctx();
  const r: S.Ctx = { ...c, reuseRecent: true };
  const no = async (x: S.Ctx, i: S.ApplyInput) => { const a = await S.submitApplication(x, i); return a.ok ? a.app.no : null; };
  const first = await no(r, omakase());
  assert.equal(await no(r, omakase()), first);
  assert.equal((await c.store.list('ops_notifications')).length, 2, '通知も増えない');
  assert.notEqual(await no(r, omakase({ detail: { timing: 'すぐ' } })), first);
  assert.notEqual(await no({ ...r, now: () => new Date(c.now().getTime() + 11 * 60_000) }, omakase()), first);
});
