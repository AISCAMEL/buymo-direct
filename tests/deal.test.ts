// 契約 → 引渡し → 支払いの専用画面：段階・次にやること・期限・金額と、ほかの人の案件が見えないこと。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  NO_FACTS, buildDealView, cleanDealInput, dealOwner, dueOf, ownsDeal, signDealToken, siteStage, verifyDealToken, type DealContract, type DealFacts,
} from '../lib/deal/core';
import { moveDealStage, saveDealInput } from '../lib/deal/admin';
import { sampleDeal } from '../lib/deal/sample';
import type { Deps } from '../lib/leads/pipeline';
import { MemoryStore } from '../lib/leads/store';
import type { Lead } from '../lib/leads/types';

const NOW = new Date('2027-01-12T03:00:00Z'); // 12時（日本時間）
const T0 = '2027-01-10T00:00:00.000Z';
const lead = (o: Partial<Lead> = {}): Lead => ({ id: 'L1', lead_no: 1, case_id: 'WB-00001', kind: 'kaitori', status: 'won', name: '導線テスト', phone_norm: '09000000001', email_norm: 'a@example.com', user_id: 'u1', summary: 'トヨタ アクア 2020年', refs: [], entries: 1, followups: {}, status_at: T0, created_at: T0, updated_at: T0, ...o });
const contract = (o: Partial<DealContract> = {}): DealContract => ({ id: 'C1', status: 'sent', sent_at: '2027-01-11T00:00:00Z', completed_at: null, price: 1_000_000, deposit: 100_000, pay_due_text: '3営業日以内', handover_text: null, agreed: false, ...o });
const view = (l: Partial<Lead>, f: Partial<DealFacts> = {}) => buildDealView(lead(l), { ...NO_FACTS, ...f }, NOW);

test('段階：申込の状態・契約書・担当者の操作から1つに決まる', () => {
  for (const [s, want] of [['new', 'apply'], ['contacted', 'apply'], ['in_review', 'apply'], ['quoted', 'quote'], ['won', 'contract'], ['closed', 'done'], ['lost', 'lost']] as const) assert.equal(siteStage(lead({ status: s }), null).stage, s === 'won' ? 'contract' : want);
  assert.equal(siteStage(lead({ status: 'quoted' }), contract()).stage, 'contract', '成約にする前に契約書を送ったとき');
  assert.equal(siteStage(lead({ status: 'quoted' }), contract({ status: 'draft' })).stage, 'quote', '下書きの契約書では進めない');
  assert.equal(siteStage(lead(), contract({ status: 'completed', completed_at: '2027-01-11T05:00:00Z' })).stage, 'handover', '契約が完了したら引渡しへ');
  const paid = { followups: { deal: { stage: 'payment', stage_at: '2027-01-11T06:00:00Z' } } };
  assert.equal(siteStage(lead(paid), contract({ status: 'completed', completed_at: '2027-01-11T05:00:00Z' })).stage, 'payment');
  assert.equal(siteStage(lead({ ...paid, status_at: '2027-01-12T00:00:00Z' }), null).stage, 'contract', '成約に付け直したら前の段階の記録は使わない');
  assert.equal(siteStage(lead({ ...paid, status: 'lost' }), null).stage, 'lost');
});

test('案件ボードのほうが進んでいれば、お客様にはそちらの段階を見せる', () => {
  assert.equal(view({ status: 'new' }, { board: 5 }).stage, 'payment');
  assert.equal(view({ status: 'won' }, { board: 1 }).stage, 'contract', '遅れているボードには合わせない');
  assert.equal(view({ status: 'won' }, { board: -1 }).stage, 'lost');
  assert.equal(view({ status: 'won' }, { board: 'error' }).stage, 'contract');
});

test('次にやること：契約 → 本人確認 → 書類 → 引渡し → 支払いの順に1つだけ', () => {
  assert.match(view({}, { contract: contract() }).action.title, /契約書を確認/);
  assert.equal(view({}, { contract: contract() }).action.href, '/contracts/C1');
  assert.equal(view({}, { contract: contract({ status: 'agreed', agreed: true }) }).action.href, '/dashboard/kyc');
  assert.match(view({}, { contract: contract({ status: 'agreed', agreed: true }), identity: 'pending' }).action.title, /必要書類/);
  const docs = Object.fromEntries(['joto', 'ininjo', 'inkan', 'shaken', 'tax', 'jibai', 'recycle'].map((k) => [k, 'ok']));
  const ho = (d: object) => view({ followups: { deal: { stage: 'handover', stage_at: T0, ...d } } });
  assert.match(ho({}).action.title, /希望日/);
  assert.match(ho({ handover_on: '2027-01-20' }).action.title, /残り7点/);
  assert.match(ho({ handover_on: '2027-01-20', docs }).action.title, /お車・鍵・書類/);
  assert.equal(ho({ handover_on: '2027-01-11', docs }).action.who, 'buymo');
  assert.match(ho({ handover_on: '2027-01-20', docs: { ...docs, inkan: 'ng' } }).action.title, /出し直す（印鑑登録証明書）/);
  assert.equal(view({ followups: { deal: { stage: 'payment', stage_at: T0 } } }).action.who, 'buymo');
});

test('不足書類・軽自動車・期限の表示', () => {
  const v = view({ summary: 'スズキ ワゴンR（軽自動車）' });
  assert.equal(v.carType, 'kei');
  assert.equal(v.missing.length, 5);
  assert.equal(dueOf('x', '2027-01-11', NOW).state, 'over');
  assert.equal(dueOf('x', '2027-01-12', NOW).state, 'today');
  assert.equal(dueOf('x', '2027-01-15', NOW).state, 'soon');
  assert.equal(dueOf('x', '2027-01-16', NOW).state, 'ok');
  assert.equal(dueOf('x', '2027-01-13', new Date('2027-01-12T15:30:00Z')).state, 'today', '日本時間の日付で数える');
});

test('金額：契約書の金額を優先し、手付金・調整額を引いた残りを出す', () => {
  const v = view({ followups: { deal: { price: 900_000, adjust: -50_000 } } }, { contract: contract() });
  assert.deepEqual(v.amounts.map((a) => a.value), [1_000_000, -50_000, -100_000, 850_000]);
  assert.equal(view({ status: 'new' }, { quote: { low: 1, high: 2, validUntil: null } }).amounts.length, 0, '提示前は金額を出さない');
});

test('画面のデータに、お客様の氏名・電話・メールを入れない', () => {
  const s = JSON.stringify(view({ name: '山田花子' }, { contract: contract() }));
  for (const x of ['山田花子', '09000000001', 'a@example.com']) assert.ok(!s.includes(x), x);
});

test('見られる人：本人の会員番号か、確認済みの同じメールだけ', () => {
  const own = dealOwner(lead(), null);
  assert.equal(ownsDeal(own, { id: 'u1' }), true);
  assert.equal(ownsDeal(own, { id: 'u2', email: 'a@example.com', email_confirmed_at: '2026-01-01' }), true);
  assert.equal(ownsDeal(own, { id: 'u2', email: 'a@example.com' }), false, '未確認のメールでは見せない');
  assert.equal(ownsDeal(own, { id: 'u2', email: 'b@example.com', email_confirmed_at: '2026-01-01' }), false, 'ほかの人');
  assert.equal(ownsDeal(own, null), false);
  assert.equal(ownsDeal(dealOwner(lead({ user_id: null, email_norm: null }), null), { id: 'u2', email: '', email_confirmed_at: 'x' }), false);
});

test('同じ電話番号で後から申し込んだ別の人には見せない・送らない', () => {
  // 本人はメールなし・未ログインで申込。別の人が同じ電話番号で申し込み、案件にその人のメールと会員番号が付いた
  const l = lead({ entries: 2, user_id: 'attacker', email_norm: 'x@evil.example' });
  const own = dealOwner(l, { userId: null, email: null });
  assert.deepEqual(own, { userId: null, email: null });
  assert.equal(ownsDeal(own, { id: 'attacker', email: 'x@evil.example', email_confirmed_at: 'x' }), false);
  assert.deepEqual(dealOwner(l, null), { userId: null, email: null }, '最初の受付を確かめられないときも見せない');
  assert.deepEqual(dealOwner(lead({ entries: 2 }), { userId: 'u1', email: 'A@example.com' }), { userId: 'u1', email: 'a@example.com' });
});

test('リンクの鍵：改ざん・別の案件・別の用途・期限切れ・メール変更後は使えない', () => {
  const exp = new Date(NOW.getTime() + 1000);
  const t = signDealToken('view', 'L1', 'a@example.com', 'sec', exp);
  const v = (o: Partial<{ t: string; p: 'view' | 'stop'; id: string; bind: string; s: string; at: Date }> = {}) => verifyDealToken(o.t ?? t, o.p ?? 'view', o.id ?? 'L1', o.bind ?? 'a@example.com', o.s ?? 'sec', o.at ?? NOW);
  assert.equal(v(), 'ok');
  assert.equal(v({ id: 'L2' }), 'bad');
  assert.equal(v({ p: 'stop' }), 'bad');
  assert.equal(v({ bind: 'b@example.com' }), 'bad');
  assert.equal(v({ s: 'other' }), 'bad');
  assert.equal(v({ at: new Date(exp.getTime() + 1000) }), 'expired');
  assert.equal(v({ t: `${Buffer.from('view.L2.9999999999').toString('base64url')}.${t.split('.')[1]}`, id: 'L2' }), 'bad');
  for (const x of ['', 'a', 'a.b', `${t}.x`]) assert.equal(v({ t: x }), 'bad');
});

test('申込状況からのリンク：照合した連絡先が本人のときだけ（DB は偽物）', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://db.example.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
  const id = '11111111-1111-4111-8111-111111111111';
  let row: Lead = lead({ id });
  let first: object | null = null;
  const orig = globalThis.fetch;
  globalThis.fetch = (async (u: RequestInfo | URL) => {
    const url = String(u instanceof Request ? u.url : u);
    return new Response(JSON.stringify(url.includes('/inquiries') ? row : first), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  try {
    const { dealLinkAfterLookup } = await import('../lib/deal/service');
    assert.match(String(await dealLinkAfterLookup(id, { email: 'A@example.com' })), new RegExp(`^/deal/${id}/open\\?t=`));
    assert.equal(await dealLinkAfterLookup(id, { email: 'b@example.com' }), null);
    assert.match(String(await dealLinkAfterLookup(id, { phone: '09000000001' })), /open/);
    assert.equal(await dealLinkAfterLookup(id, { phone: '09000000002' }), null);
    assert.equal(await dealLinkAfterLookup(id, {}), null);
    row = lead({ id, entries: 2, email_norm: 'x@evil.example', refs: [{ table: 'appraisal_requests', id, source: '', at: T0 }] }); first = { user_id: null, contact_email: null };
    assert.equal(await dealLinkAfterLookup(id, { email: 'x@evil.example' }), null, '後から付いたメール');
    assert.equal(await dealLinkAfterLookup(id, { phone: '09000000001' }), null, '別の申込がまとまった案件は電話だけでは不可');
    row = lead({ id, kind: 'haisha' });
    assert.equal(await dealLinkAfterLookup(id, { email: 'a@example.com' }), null, '車買取だけ');
    row = lead({ id, followups: { blocked: { block_id: 'b' } } });
    assert.equal(await dealLinkAfterLookup(id, { email: 'a@example.com' }), null);
    assert.equal(await dealLinkAfterLookup('not-an-id', { email: 'a@example.com' }), null);
  } finally { globalThis.fetch = orig; }
});

test('入力の確認：日付・金額・書類', () => {
  const ok = cleanDealInput({ car_type: 'kei', handover_on: '2027-01-20', price: '１,０００,０００円', deposit: '', adjust: '-5,000', doc_shinsei: 'ok', doc_joto: 'ok', doc_tax: 'x' });
  assert.ok(ok.ok);
  if (ok.ok) { assert.equal(ok.patch.price, 1_000_000); assert.equal(ok.patch.adjust, -5000); assert.deepEqual(ok.patch.docs, { shinsei: 'ok', shaken: 'todo', tax: 'todo', jibai: 'todo', recycle: 'todo' }); }
  assert.equal(cleanDealInput({ handover_on: '2027-02-30' }).ok, false);
  assert.equal(cleanDealInput({ price: 'abc' }).ok, false);
  assert.equal(cleanDealInput({ price: '100', deposit: '200' }).ok, false);
});

test('本部の操作：段階の更新・同時の編集・取り違えを防ぐ', async () => {
  let now = NOW;
  const store = new MemoryStore();
  const deps = { store, now: () => now, tx: {} } as unknown as Deps;
  const l = await store.createLead({ kind: 'kaitori', name: '導線テスト', phone_norm: null, email_norm: null, user_id: null, summary: '', refs: [] }, now);
  await store.updateLead(l.id, { followups: { q2: 'keep' } }, now);
  const rev = l.updated_at;
  now = new Date(NOW.getTime() + 1000);
  const a = await saveDealInput(deps, l.id, rev, { handover_on: '2027-01-20' });
  assert.ok(a.ok);
  assert.equal(l.followups.q2, 'keep', 'ほかの記録を消さない');
  assert.equal((await saveDealInput(deps, l.id, rev, {})).ok, false, '古い画面からの保存は断る');
  assert.equal((await moveDealStage(deps, l.id, rev, 'handover')).ok, false);
  now = new Date(NOW.getTime() + 2000);
  const b = await moveDealStage(deps, l.id, l.updated_at, 'handover');
  assert.ok(b.ok && b.statusChanged);
  assert.equal(l.status, 'won');
  assert.equal(siteStage(l, null).stage, 'handover');
  assert.equal((await moveDealStage(deps, l.id, l.updated_at, 'handover')).ok, false, '同じ段階');
  now = new Date(NOW.getTime() + 3000);
  await moveDealStage(deps, l.id, l.updated_at, 'done');
  assert.equal(l.status, 'closed');
  now = new Date(NOW.getTime() + 4000);
  await moveDealStage(deps, l.id, l.updated_at, 'payment');
  assert.equal(siteStage(l, null).stage, 'payment', '戻せる');
  assert.equal((await moveDealStage(deps, l.id, l.updated_at, 'x' as 'done')).ok, false);
});

test('権限：本部の操作はすべて管理者を確かめてから、監査の記録を残す', () => {
  const src = readFileSync(path.join(__dirname, '../app/admin/deals/actions.ts'), 'utf8');
  for (const f of src.split('export async function ').slice(1)) {
    assert.ok(f.indexOf('adminContext()') > 0 && f.indexOf('adminContext()') < f.indexOf('liveDeps()'), f.slice(0, 20));
    assert.match(f, /logAdminChange/);
  }
  for (const p of ['deals/page.tsx', 'deals/[id]/page.tsx', 'step-mail/page.tsx']) assert.match(readFileSync(path.join(__dirname, '../app/admin', p), 'utf8'), /await requireAdmin\(\);/);
});

test('見本はどの段階も「導線テスト」と分かる', () => {
  for (const s of ['apply', 'quote', 'contract', 'handover', 'payment', 'done', 'lost'] as const) { const v = sampleDeal(s, NOW).view; assert.equal(v.stage, s); assert.equal(v.isTest, true); }
});
