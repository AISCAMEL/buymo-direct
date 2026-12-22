// 申込の一元管理：申込 → 自動返信（1回だけ）→ 一元管理への登録 → 後追い → 対応済みで停止、を一続きで確かめる。
// 送信はすべて偽物（記録するだけ）。実在のお客様には送らない。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../lib/leads/store';
import { followupsStopped, intakeLead, processDue, resendJob, runFollowups, setFollowupsStopped, setLeadStatus, syncStatusByRef, type Deps } from '../lib/leads/pipeline';
import { buildSetupSql, sqlEditorUrl, INQUIRIES_MIGRATION } from '../lib/leads/setup';
import { parseMigration } from '../lib/migrations';
import type { Transport, SendResult } from '../lib/leads/transport';
import type { LeadInput } from '../lib/leads/types';
import { normEmail, normPhone } from '../lib/leads/types';

type Sent = { ch: string; to?: string; subject?: string; body: string };

function fakeTx(opts: { slack?: boolean; ops?: string | null; failEmail?: number; failGas?: number } = {}) {
  const sent: Sent[] = [];
  let emailFails = opts.failEmail ?? 0;
  let gasFails = opts.failGas ?? 0;
  let seq = 7100;
  const tx: Transport = {
    async email(to, subject, html): Promise<SendResult> {
      if (emailFails > 0) { emailFails--; return { ok: false, error: 'Resend 500' }; }
      sent.push({ ch: 'email', to, subject, body: html }); return { ok: true };
    },
    opsEmail: () => (opts.ops === undefined ? 'ops@example.test' : opts.ops),
    slackConfigured: () => opts.slack ?? true,
    async slack(p) { sent.push({ ch: 'slack', body: JSON.stringify(p) }); return { ok: true }; },
    gasConfigured: () => true,
    async gas(body) {
      if (gasFails > 0) { gasFails--; return { ok: false, error: 'GAS タイムアウト' }; }
      sent.push({ ch: 'gas', body: JSON.stringify(body) });
      if (body.type === 'case' && !body.id) return { ok: true, data: { ok: true, id: `CS-${++seq}` } };
      if (body.type === 'buymo_lead') return { ok: true, data: { ok: true, caseId: `CS-${++seq}` } };
      return { ok: true, data: { ok: true } };
    },
    async line(userId, text) { sent.push({ ch: 'line', to: userId, body: text }); return { ok: true }; },
    site: () => 'https://buymo.test',
  };
  return { tx, sent };
}

function clock(start: string) {
  let t = new Date(start).getTime();
  return { now: () => new Date(t), advance: (h: number) => { t += h * 3600_000; } };
}

const SECRET = '社内メモ：相場より高めに買いたい（極秘）';
const lp = (over: Partial<LeadInput> = {}): LeadInput => ({
  kind: 'kaitori', entry: '買取LP（軽自動車）', name: 'テスト 太郎', phone: '090-0000-1234', email: 'test-taro@example.test',
  summary: 'スズキ ハスラー 2019年 / 52,000km',
  lines: ['車種：スズキ ハスラー', '年式：2019年', '走行距離：52,000km', '状態：良い'],
  customerLines: ['お名前：テスト 太郎 様', 'お電話：末尾 1234', 'お車：スズキ ハスラー 2019年 / 52,000km'],
  internalNotes: SECRET, ref: { table: 'appraisal_requests', id: 'apr-1' }, register: true, source: '買取LP（軽自動車）／参照元：google.com', photos: [],
  ...over,
});

test('normalize: 電話・メールの正規化', () => {
  assert.equal(normPhone('+81 90-0000-1234'), '09000001234');
  assert.equal(normPhone('０９０ー００００ー１２３４'), '09000001234');
  assert.equal(normPhone('123'), null);
  assert.equal(normEmail(' Test@Example.TEST '), 'test@example.test');
  assert.equal(normEmail('U123@line.noreply.buymo.me'), null);
});

test('e2e: 申込 → 自動返信1回 → 登録 → 後追い → 対応済みで停止', async () => {
  const store = new MemoryStore();
  const { tx, sent } = fakeTx();
  const c = clock('2026-12-14T01:00:00Z'); // 月曜 10:00 JST
  const deps: Deps = { store, tx, now: c.now };

  // 1) 申込
  const r = await intakeLead(lp(), deps);
  assert.equal(r.persistent, true);
  assert.equal(r.duplicate, false);
  assert.equal(r.caseId, 'CS-7101', '案件ボードの案件IDを受付番号にする');
  assert.deepEqual(r.jobs.map((j) => `${j.kind}:${j.status}`), ['gas:sent', 'autoreply_email:sent', 'ops_email:sent', 'slack:sent']);
  // 案件ボードへは「記録だけ」（Slack はサイトから送る）
  const gas = JSON.parse(sent.find((s) => s.ch === 'gas')!.body);
  assert.equal(gas.type, 'case'); assert.equal(gas.phone, '090-0000-1234');
  // 自動返信は申込者に1通、受付番号入り
  const auto = sent.filter((s) => s.ch === 'email' && s.to === 'test-taro@example.test');
  assert.equal(auto.length, 1);
  assert.match(auto[0].subject!, /CS-7101/);
  assert.match(auto[0].body, /lin\.ee\/XgqhlBu/);
  // 社内通知（メール・Slack）
  assert.ok(sent.some((s) => s.ch === 'email' && s.to === 'ops@example.test' && /CS-7101/.test(s.subject!)));
  assert.ok(sent.some((s) => s.ch === 'slack' && /090-0000-1234/.test(s.body) && /新規受付/.test(s.body)));

  // 2) 同じお客様が別の入口（お問い合わせ・買取の相談）から → 同じ案件にまとめ、自動返信は今回の分も送る
  const r2 = await intakeLead(lp({ entry: 'お問い合わせフォーム（買取・無料査定について）', replyKind: 'contact', phone: null, email: 'TEST-TARO@example.test', ref: { table: 'contact_messages', id: 'cm-1' } }), deps);
  assert.equal(r2.duplicate, true);
  assert.equal(r2.caseId, 'CS-7101');
  assert.deepEqual(r2.jobs.map((j) => j.kind).sort(), ['autoreply_email', 'gas_note', 'ops_email', 'slack']);
  assert.equal(r2.mail, 'sent');
  assert.equal(sent.filter((s) => s.ch === 'email' && s.to === 'test-taro@example.test').length, 2, '自動返信は申込1回につき1通');
  assert.equal(store.leads.length, 1);
  assert.equal(store.leads[0].entries, 2);
  assert.ok(sent.some((s) => s.ch === 'gas' && /"type":"note"/.test(s.body) && /CS-7101/.test(s.body)));
  // 同じ受付の二重送信（同じ ref）は何もしない
  const before = sent.length;
  const r3 = await intakeLead(lp(), deps);
  assert.equal(r3.duplicate, true); assert.equal(sent.length, before);

  // 3) 翌営業日の朝：未対応のまま → 社内リマインド
  c.advance(23); // 火曜 9:00 JST
  let f = await runFollowups(deps);
  assert.equal(f.digest, 1);
  assert.ok(sent.some((s) => s.ch === 'slack' && /未対応/.test(s.body) && /CS-7101/.test(s.body)));
  // 同じ日にもう一度回しても二重に送らない
  const n = sent.length; await runFollowups(deps); assert.equal(sent.length, n);

  // 4) 査定額を提示（返信待ち）→ 2日後・5日後に申込者へ声かけ（各1回）
  await syncStatusByRef('appraisal_requests', 'apr-1', 'quoted', deps);
  assert.equal(store.leads[0].status, 'quoted');
  c.advance(24); await runFollowups(deps);
  assert.equal(sent.filter((s) => /査定額について/.test(s.subject ?? '')).length, 0, '1日目はまだ送らない');
  c.advance(24); await runFollowups(deps);
  assert.equal(sent.filter((s) => s.to === 'test-taro@example.test' && /査定額/.test(s.subject ?? '')).length, 1, '2日目に1回');
  c.advance(24); await runFollowups(deps);
  assert.equal(sent.filter((s) => s.to === 'test-taro@example.test' && /査定額/.test(s.subject ?? '')).length, 1, '3日目は送らない');

  // 5) 対応済み（成約）→ 以降は声かけ・リマインドとも止まる
  await setLeadStatus(store.leads[0].id, 'won', deps);
  const stopAt = sent.length;
  for (let d = 0; d < 10; d++) { c.advance(24); await runFollowups(deps); }
  assert.equal(sent.filter((s, i) => i >= stopAt && (s.to === 'test-taro@example.test' || /CS-7101/.test(s.body))).length, 0, '対応済みのあとは何も送らない');
  // 後戻り（査定中）では成約を上書きしない
  await syncStatusByRef('appraisal_requests', 'apr-1', 'in_review', deps);
  assert.equal(store.leads[0].status, 'won');
});

test('後追い：送る前に状態が変わったら声かけメールは送らない', async () => {
  const store = new MemoryStore();
  const { tx, sent } = fakeTx({ failEmail: 0 });
  const c = clock('2026-12-14T01:00:00Z');
  const deps: Deps = { store, tx, now: c.now };
  await intakeLead(lp(), deps);
  await setLeadStatus(store.leads[0].id, 'quoted', deps);
  // 声かけジョブを作った直後に送信が失敗 → 再送前に「見送り」
  const failing = fakeTx({ failEmail: 1 });
  c.advance(49);
  await runFollowups({ ...deps, tx: failing.tx });
  const job = store.jobs.find((j) => j.kind === 'followup_email')!;
  assert.equal(job.status, 'failed');
  await setLeadStatus(store.leads[0].id, 'lost', deps);
  assert.equal(store.jobs.find((j) => j.id === job.id)!.status, 'skipped');
  c.advance(48); await processDue(deps);
  assert.equal(sent.filter((s) => /査定額/.test(s.subject ?? '')).length, 0);
});

test('送信失敗は記録して再送し、5回失敗で要確認（dead）。管理画面から再送できる', async () => {
  const store = new MemoryStore();
  const f = fakeTx({ failEmail: 99 });
  const c = clock('2026-12-14T01:00:00Z');
  const deps: Deps = { store, tx: f.tx, now: c.now };
  const r = await intakeLead(lp(), deps);
  const auto = () => store.jobs.find((j) => j.kind === 'autoreply_email')!;
  assert.equal(r.jobs.find((j) => j.kind === 'autoreply_email')!.status, 'failed');
  assert.equal(auto().last_error, 'Resend 500');
  // 間隔（10分→1時間→6時間→1日）を空けて再送
  for (const h of [0.2, 1.1, 6.1, 24.1]) { c.advance(h); await processDue(deps); }
  assert.equal(auto().attempts, 5);
  assert.equal(auto().status, 'dead');
  // それ以上は自動では送らない
  c.advance(48); await processDue(deps); assert.equal(auto().attempts, 5);
  // 管理画面の再送（メールが直ったあと）
  const ok = fakeTx();
  assert.equal(await resendJob(auto().id, { ...deps, tx: ok.tx }), 'sent');
  assert.equal(ok.sent.filter((s) => s.to === 'test-taro@example.test').length, 1);
  // 送信済みはもう一度押しても送らない
  assert.equal(await resendJob(auto().id, { ...deps, tx: ok.tx }), 'sent');
  assert.equal(ok.sent.filter((s) => s.to === 'test-taro@example.test').length, 1);
});

test('案件ボード（GAS）の失敗：サイトの受付番号で自動返信し、再送で登録される', async () => {
  const store = new MemoryStore();
  const f = fakeTx({ failGas: 1 });
  const c = clock('2026-12-14T01:00:00Z');
  const deps: Deps = { store, tx: f.tx, now: c.now };
  const r = await intakeLead(lp(), deps);
  assert.equal(r.caseId, 'WB-00001');
  assert.equal(r.jobs.find((j) => j.kind === 'gas')!.status, 'failed');
  c.advance(0.2); await processDue(deps);
  assert.equal(store.jobs.find((j) => j.kind === 'gas')!.status, 'sent');
  assert.ok(store.leads[0].refs.some((x) => x.table === 'board' && x.id === 'CS-7101'));
});

test('Slack Webhook 未設定：案件ボード（buymo_lead）に通知を任せ、メール欄は空で送る', async () => {
  const store = new MemoryStore();
  const f = fakeTx({ slack: false, ops: null });
  const deps: Deps = { store, tx: f.tx, now: clock('2026-12-14T01:00:00Z').now };
  const r = await intakeLead(lp(), deps);
  const gas = JSON.parse(f.sent.find((s) => s.ch === 'gas')!.body);
  assert.equal(gas.type, 'buymo_lead');
  assert.equal(gas.email, '', 'GAS の旧案内メールを出さない');
  assert.equal(gas.phone, '090-0000-1234');
  assert.match(gas.genre, /test-taro@example\.test/);
  assert.equal(r.jobs.find((j) => j.kind === 'slack')!.status, 'skipped');
  assert.equal(r.jobs.find((j) => j.kind === 'ops_email')!.status, 'skipped');
  // 送らなかった理由が残る
  assert.match(store.jobs.find((j) => j.kind === 'slack')!.last_error!, /SLACK_KAITORI_WEBHOOK_URL/);
});

test('個人情報・社内メモは申込者向けに出さない', async () => {
  const store = new MemoryStore();
  const f = fakeTx();
  const c = clock('2026-12-14T01:00:00Z');
  const deps: Deps = { store, tx: f.tx, now: c.now };
  await intakeLead(lp({ userId: 'user-1' }), deps);
  await setLeadStatus(store.leads[0].id, 'quoted', deps);
  c.advance(130); await runFollowups(deps);
  const customer = f.sent.filter((s) => (s.ch === 'email' && s.to === 'test-taro@example.test') || s.ch === 'line');
  assert.ok(customer.length >= 3, '自動返信メール・LINE・声かけ');
  for (const s of customer) {
    const t = `${s.subject ?? ''}${s.body}`;
    assert.ok(!t.includes('極秘') && !t.includes('社内メモ'), '社内メモが出ていない');
    assert.ok(!t.includes('090-0000-1234') && !t.includes('09000001234'), '電話番号を丸ごと出さない');
    assert.ok(!t.includes('google.com') && !t.includes('参照元'), '流入元を出さない');
    assert.ok(!t.includes('/admin'), '管理画面のリンクを出さない');
    assert.ok(!/AI/.test(t.replace(/MAIL|EMAIL/g, '')), '「AI」の言葉を出さない');
    assert.ok(!t.includes('本部'), '「本部」ではなく「担当者」');
  }
  // 社内向けには社内メモが入る
  assert.ok(f.sent.some((s) => s.ch === 'slack' && s.body.includes('極秘')));
  assert.ok(f.sent.some((s) => s.ch === 'email' && s.to === 'ops@example.test' && s.body.includes('極秘')));
  // LINE は会員（LINEログイン）にだけ1回
  assert.equal(f.sent.filter((s) => s.ch === 'line').length, 1);
});

test('申込テーブルが無いとき：その場で送信し、失敗だけを記録する（受付番号は案件ボードのもの）', async () => {
  const notReady = new MemoryStore(); notReady.ready = async () => false;
  const failed: string[] = [];
  const f = fakeTx({ failEmail: 1 });
  const r = await intakeLead(lp(), { store: notReady, tx: f.tx, now: clock('2026-12-14T01:00:00Z').now, audit: { async failed(j) { failed.push(`${j.kind}:${j.last_error}`); } } });
  assert.equal(r.persistent, false);
  assert.equal(r.caseId, 'CS-7101');
  assert.equal(r.leadId, null);
  assert.deepEqual(failed, ['autoreply_email:Resend 500']);
  assert.equal(notReady.leads.length, 0, '本物のストアには書かない');
  // 案件ボードに載らなかったときも、偽の受付番号を出さない
  const g = fakeTx({ failGas: 1 });
  const r2 = await intakeLead(lp(), { store: notReady, tx: g.tx, now: clock('2026-12-14T01:00:00Z').now, audit: { async failed() {} } });
  assert.equal(r2.caseId, null);
  const mail = g.sent.find((s) => s.to === 'test-taro@example.test')!;
  assert.ok(!/WB-|null/.test(mail.subject!));
});

test('種類が違う申込（廃車と車買取）は別の案件。完了した案件のあとの申込は新しい案件', async () => {
  const store = new MemoryStore();
  const f = fakeTx();
  const deps: Deps = { store, tx: f.tx, now: clock('2026-12-14T01:00:00Z').now };
  await intakeLead(lp(), deps);
  await intakeLead(lp({ kind: 'haisha', entry: '廃車買取LP', ref: { table: 'haisha_requests', id: 'h-1' } }), deps);
  assert.equal(store.leads.length, 2);
  await setLeadStatus(store.leads[0].id, 'closed', deps);
  const r = await intakeLead(lp({ ref: { table: 'appraisal_requests', id: 'apr-2' } }), deps);
  assert.equal(r.duplicate, false);
  assert.equal(store.leads.length, 3);
});

test('案件ボードが { status: "error" } を返したら失敗として記録する（本番の案件ボードの返し方）', async () => {
  const { liveTransport } = await import('../lib/leads/transport');
  const orig = globalThis.fetch;
  process.env.GAS_LEAD_URL = 'https://gas.example.test/exec';
  globalThis.fetch = (async () => new Response(JSON.stringify({ status: 'error', message: 'case not found' }), { status: 200 })) as typeof fetch;
  try {
    const r = await liveTransport.gas({ type: 'note', id: 'CS-1', text: 'x' });
    assert.equal(r.ok, false);
    assert.match(r.error!, /case not found/);
    globalThis.fetch = (async () => new Response(JSON.stringify({ status: 'ok', action: 'created', id: 'CS-7200' }), { status: 200 })) as typeof fetch;
    const ok = await liveTransport.gas({ type: 'case', name: 'テスト' });
    assert.equal(ok.ok, true); assert.equal(ok.data?.id, 'CS-7200');
  } finally { globalThis.fetch = orig; delete process.env.GAS_LEAD_URL; }
});

test('社内リマインドは Slack か社内メールで送る（どちらも無ければ失敗として残る）', async () => {
  const store = new MemoryStore();
  const f = fakeTx({ slack: false, ops: null });
  const c = clock('2026-12-14T01:00:00Z');
  const deps: Deps = { store, tx: f.tx, now: c.now };
  await intakeLead(lp(), deps);
  c.advance(23); await runFollowups(deps);
  const d = store.jobs.find((j) => j.kind === 'digest')!;
  assert.equal(d.status, 'failed');
  assert.match(d.last_error!, /OPS_EMAIL/);
  assert.ok(!f.sent.some((s) => s.ch === 'gas' && /BUYMO-REMIND/.test(s.body)));
});

test('後追いだけ止める：状態はそのまま、送っていない声かけメールも止まり、再開すれば次の回から送る', async () => {
  const store = new MemoryStore();
  const { tx, sent } = fakeTx();
  const c = clock('2026-12-14T01:00:00Z');
  const deps: Deps = { store, tx, now: c.now };
  await intakeLead(lp(), deps);
  const id = store.leads[0].id;
  await setLeadStatus(id, 'quoted', deps);
  // 2日目の声かけを作った直後に送信が失敗 → 再送前に担当者が「後追いを止める」
  const failing = fakeTx({ failEmail: 1 });
  c.advance(49);
  await runFollowups({ ...deps, tx: failing.tx });
  const job = store.jobs.find((j) => j.kind === 'followup_email')!;
  assert.equal(job.status, 'failed');
  assert.equal(await setFollowupsStopped(id, true, deps), true);
  assert.equal(await setFollowupsStopped(id, true, deps), false, '2回押しても変わらない');
  assert.equal(followupsStopped((await store.getLead(id))!), true);
  assert.equal((await store.getLead(id))!.status, 'quoted', '状態は変えない');
  assert.equal(store.jobs.find((j) => j.id === job.id)!.status, 'skipped');
  // 5日目になっても送らない（再送の処理でも送らない）
  c.advance(72); await runFollowups(deps); await processDue(deps);
  assert.equal(sent.filter((x) => /査定額/.test(x.subject ?? '')).length, 0);
  assert.equal(store.jobs.filter((j) => j.kind === 'followup_email').length, 1, '止めている間は新しい声かけを作らない');
  // 再開すると、まだ送っていない回（5日目）から送る
  assert.equal(await setFollowupsStopped(id, false, deps), true);
  assert.equal(followupsStopped((await store.getLead(id))!), false);
  await runFollowups(deps);
  assert.equal(sent.filter((x) => x.ch === 'email' && x.to === 'test-taro@example.test' && /査定/.test(x.subject ?? '')).length >= 1, true);
});

test('後追いの記録：2日目と5日目が同じ日に重なっても両方残る', async () => {
  const store = new MemoryStore();
  const { tx } = fakeTx();
  const c = clock('2026-12-14T01:00:00Z');
  const deps: Deps = { store, tx, now: c.now };
  await intakeLead(lp(), deps);
  await setLeadStatus(store.leads[0].id, 'quoted', deps);
  c.advance(24 * 6); // cron が数日止まっていた
  await runFollowups(deps);
  const f = (await store.getLead(store.leads[0].id))!.followups;
  assert.ok(f.q2 && f.q5, JSON.stringify(f));
});

test('1回だけの設定：Supabase の入力画面の URL と、貼り付け用の SQL（無ければ作る形）を用意する', () => {
  assert.equal(sqlEditorUrl('https://redkjbicdervrziqbyjf.supabase.co'), 'https://supabase.com/dashboard/project/redkjbicdervrziqbyjf/sql/new');
  assert.equal(sqlEditorUrl('https://example.com'), null);
  assert.equal(sqlEditorUrl(undefined), null);
  const files = [
    parseMigration('20240807_marketing_drafts.sql', 'create table if not exists public.marketing_drafts (id uuid);'),
    parseMigration(INQUIRIES_MIGRATION, 'create table if not exists public.inquiries (id uuid);'),
  ];
  const both = buildSetupSql(files, ['20240807_marketing_drafts.sql', INQUIRIES_MIGRATION]);
  assert.ok(both.indexOf('marketing_drafts') < both.indexOf('public.inquiries'), '名前の順');
  // 未反映の一覧が取れないときは inquiries の分だけ
  const only = buildSetupSql(files, []);
  assert.match(only, /public\.inquiries/);
  assert.doesNotMatch(only, /marketing_drafts \(/);
});

test('本物の inquiries の SQL は「無ければ作る」形で、データを消す文を含まない', async () => {
  const fs = await import('node:fs');
  const sql = fs.readFileSync(`supabase/migrations/${INQUIRIES_MIGRATION}`, 'utf8').toLowerCase();
  assert.match(sql, /create table if not exists public\.inquiries/);
  assert.match(sql, /create table if not exists public\.inquiry_outbox/);
  assert.doesNotMatch(sql, /\bdrop table\b|\btruncate\b|\bdelete from\b|alter table [^;]* (drop|alter) column/);
});
