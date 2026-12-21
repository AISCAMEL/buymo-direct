// 申込のブロック（業者の営業など）：ブロック中の相手からの申込は記録だけして何も送らない／一般のお客様は巻き込まない。
// 送信はすべて偽物（記録するだけ）。実在のお客様には送らない。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../lib/leads/store';
import { intakeLead, processDue, registerBlock, releaseBlock, runFollowups, setLeadStatus, type Deps } from '../lib/leads/pipeline';
import { MemoryBlockStore, blockChoices, blockedMark, findBlock, matchBlock, normalizeBlockValue, type InquiryBlock } from '../lib/leads/blocks';
import { OPEN_STATUSES, type LeadInput } from '../lib/leads/types';
import type { Transport } from '../lib/leads/transport';

function fakeTx() {
  const sent: { ch: string; to?: string; body: string }[] = [];
  let seq = 9000;
  const tx: Transport = {
    async email(to, _s, html) { sent.push({ ch: 'email', to, body: html }); return { ok: true }; },
    opsEmail: () => 'ops@example.test',
    slackConfigured: () => true,
    async slack(p) { sent.push({ ch: 'slack', body: JSON.stringify(p) }); return { ok: true }; },
    gasConfigured: () => true,
    async gas(body) { sent.push({ ch: 'gas', body: JSON.stringify(body) }); return { ok: true, data: { ok: true, id: body.type === 'case' && !body.id ? `CS-${++seq}` : undefined } }; },
    async line(userId, text) { sent.push({ ch: 'line', to: userId, body: text }); return { ok: true }; },
    site: () => 'https://buymo.test',
  };
  return { tx, sent };
}

const NOW = new Date('2026-12-21T03:00:00Z'); // 月曜 12:00 JST
function setup() {
  const store = new MemoryStore();
  const blocks = new MemoryBlockStore();
  const { tx, sent } = fakeTx();
  let t = NOW.getTime();
  const deps: Deps = { store, tx, now: () => new Date(t), blocks };
  return { store, blocks, sent, deps, advanceDays: (d: number) => { t += d * 86_400_000; } };
}

const vendor = (over: Partial<LeadInput> = {}): LeadInput => ({
  kind: 'contact', replyKind: 'contact', entry: 'お問い合わせフォーム（その他）', name: 'テスト営業 株式会社', phone: '03-0000-0000', email: 'sales@vendor-test.example',
  summary: 'その他：上位表示サービスのご案内', lines: ['種別：その他', '内容：上位表示サービスのご案内'], customerLines: ['お名前：テスト営業 様'],
  ref: { table: 'contact_messages', id: `cm-${Math.random()}` }, register: false, source: 'お問い合わせフォーム', ...over,
});
const customer = (over: Partial<LeadInput> = {}): LeadInput => ({
  kind: 'kaitori', entry: '買取LP', name: 'テスト 花子', phone: '090-1111-2222', email: 'hanako@gmail.com',
  summary: 'トヨタ アクア 2019年', lines: ['車種：トヨタ アクア'], customerLines: ['お名前：テスト 花子 様'],
  ref: { table: 'appraisal_requests', id: `apr-${Math.random()}` }, register: true, source: '買取LP', ...over,
});

test('対象の正規化：メール・電話・ドメイン（URLや@付きも可）。フリーメール・携帯キャリアのドメインは不可', () => {
  assert.deepEqual(normalizeBlockValue('email', ' Sales@Vendor-Test.Example '), { value: 'sales@vendor-test.example' });
  assert.deepEqual(normalizeBlockValue('phone', '０３−００００−００００'), { value: '0300000000' });
  assert.deepEqual(normalizeBlockValue('domain', 'https://Vendor-Test.example/contact'), { value: 'vendor-test.example' });
  assert.deepEqual(normalizeBlockValue('domain', 'foo@vendor-test.example'), { value: 'vendor-test.example' });
  for (const d of ['gmail.com', 'yahoo.co.jp', 'docomo.ne.jp', 'i.softbank.jp', 'ezweb.ne.jp', 'icloud.com', 'buymo.me']) {
    assert.ok('error' in normalizeBlockValue('domain', d), `${d} はドメインでブロックできない`);
  }
  assert.ok('error' in normalizeBlockValue('domain', 'not a domain'));
  assert.ok('error' in normalizeBlockValue('email', 'abc'));
  assert.ok('error' in normalizeBlockValue('phone', '123'));
});

test('当たり判定：ドメインは下の階層も対象・似た名前は対象外・解除済みは対象外', () => {
  const b = (kind: InquiryBlock['kind'], value: string, released_at: string | null = null): InquiryBlock => ({ id: `${kind}-${value}`, kind, value, reason: null, source_lead_id: null, source_case_id: null, created_by: null, created_at: '', released_at, released_by: null });
  const list = [b('domain', 'vendor-test.example'), b('phone', '0300000000'), b('email', 'old@else.example', '2026-12-01T00:00:00Z')];
  assert.equal(matchBlock(list, { email: 'a@vendor-test.example' })?.kind, 'domain');
  assert.equal(matchBlock(list, { email: 'a@mail.vendor-test.example' })?.kind, 'domain');
  assert.equal(matchBlock(list, { email: 'a@notvendor-test.example' }), null);
  assert.equal(matchBlock(list, { phone: '+81 3-0000-0000' })?.kind, 'phone');
  assert.equal(matchBlock(list, { email: 'old@else.example' }), null, '解除済み');
  assert.equal(matchBlock(list, {}), null);
});

test('確認画面の選択肢：フリーメールのお客様はドメインを選べない', () => {
  const c = blockChoices({ email_norm: 'hanako@gmail.com', phone_norm: null });
  assert.equal(c.find((x) => x.kind === 'email')!.disabled, null);
  assert.match(c.find((x) => x.kind === 'domain')!.disabled!, /フリーメール/);
  assert.match(c.find((x) => x.kind === 'phone')!.disabled!, /ありません/);
});

test('ブロック中の相手からの申込：記録だけ（見送り・ブロック済み）。自動返信・社内メール・Slack・LINE・案件ボードは送らない', async () => {
  const { store, blocks, sent, deps } = setup();
  await blocks.add({ kind: 'email', value: 'sales@vendor-test.example', reason: '業者の営業', source_lead_id: null, source_case_id: null, created_by: null }, NOW);
  const r = await intakeLead(vendor({ userId: 'user-vendor', register: true }), deps);
  assert.equal(r.blocked, true);
  assert.deepEqual(r.jobs, []);
  assert.equal(sent.length, 0, '何も送らない');
  const lead = (await store.getLead(r.leadId!))!;
  assert.equal(lead.status, 'lost');
  assert.equal(blockedMark(lead)?.via, 'arrival');
  assert.equal((await store.listLeads(OPEN_STATUSES, 100)).length, 0, '対応中の一覧に出ない');
  assert.equal((await store.listBlockedLeads(100)).length, 1, 'ブロック済みとして別に見られる');
  assert.equal((await store.jobsForLead(lead.id)).length, 0);
});

test('ドメインのブロックは同じ会社の別の人も対象。一般のお客様（gmail）はふだんどおり', async () => {
  const { blocks, sent, deps } = setup();
  await blocks.add({ kind: 'domain', value: 'vendor-test.example', reason: null, source_lead_id: null, source_case_id: null, created_by: null }, NOW);
  const r1 = await intakeLead(vendor({ email: 'other@vendor-test.example', phone: null }), deps);
  assert.equal(r1.blocked, true);
  assert.equal(sent.length, 0);
  const r2 = await intakeLead(customer(), deps);
  assert.equal(r2.blocked, undefined);
  assert.deepEqual(r2.jobs.map((j) => `${j.kind}:${j.status}`), ['gas:sent', 'autoreply_email:sent', 'ops_email:sent', 'slack:sent']);
});

test('ブロックの確認に失敗したら、ブロックせずにふだんどおり受け付ける（お客様の申込を落とさない）', async () => {
  const { blocks, deps } = setup();
  await blocks.add({ kind: 'email', value: 'hanako@gmail.com', reason: null, source_lead_id: null, source_case_id: null, created_by: null }, NOW);
  blocks.fail = true;
  assert.equal(await findBlock({ email: 'hanako@gmail.com' }, blocks), null);
  const r = await intakeLead(customer(), deps);
  assert.equal(r.blocked, undefined);
  assert.ok(r.jobs.some((j) => j.kind === 'autoreply_email' && j.status === 'sent'));
});

test('申込からブロックを登録：見送りにし、送っていない連絡を止め、同じ相手の次の申込は送らない。解除すれば元どおり', async () => {
  const { store, blocks, sent, deps } = setup();
  // 業者の営業が通常どおり受け付けられてしまった（WB-… の状態）
  const first = await intakeLead(vendor(), deps);
  assert.ok(first.jobs.length > 0);
  const lead = (await store.getLead(first.leadId!))!;
  // 再送待ちの送信がある状態を作る
  const pending = await store.enqueue({ lead_id: lead.id, kind: 'ops_email', dedupe_key: `x:${lead.id}`, payload: {} }, NOW);
  await store.updateJob(pending!.id, { status: 'failed' }, NOW);

  const r = await registerBlock(lead.id, ['email', 'domain', 'phone'], { reason: '業者の営業', status: 'lost', by: 'admin-1' }, deps);
  assert.deepEqual(r!.blocks.map((b) => `${b.kind}:${b.value}:${b.created}`), ['email:sales@vendor-test.example:true', 'domain:vendor-test.example:true', 'phone:0300000000:true']);
  assert.equal(r!.statusChanged, true);
  const after = (await store.getLead(lead.id))!;
  assert.equal(after.status, 'lost', '申込は消さずに見送り');
  assert.equal(blockedMark(after)?.via, 'registered');
  assert.equal((await store.getJob(pending!.id))!.status, 'skipped', '再送待ちは止める');
  assert.equal((await processDue(deps)).sent, 0);

  // 同じ登録をもう一度：重複して作らない
  const again = await registerBlock(lead.id, ['email'], { reason: null, status: null, by: 'admin-1' }, deps);
  assert.equal(again!.blocks[0].created, false);
  assert.equal(blocks.rows.length, 3);

  // 次の申込は送らない
  const n = sent.length;
  const r2 = await intakeLead(vendor(), deps);
  assert.equal(r2.blocked, true);
  assert.equal(sent.length, n);

  // 解除：これからの申込はふだんどおり
  for (const b of [...blocks.rows]) assert.equal(await releaseBlock(b.id, 'admin-1', deps), true);
  assert.equal(await releaseBlock(blocks.rows[0].id, 'admin-1', deps), false, '解除済み');
  const r3 = await intakeLead(vendor(), deps);
  assert.equal(r3.blocked, undefined);
  assert.ok(r3.jobs.some((j) => j.kind === 'ops_email' && j.status === 'sent'));
});

test('フリーメールのドメインは選んでも登録しない（メールアドレスだけ登録される）', async () => {
  const { store, blocks, deps } = setup();
  const first = await intakeLead(customer({ email: 'spam-sales@gmail.com' }), deps);
  const r = await registerBlock(first.leadId!, ['domain', 'email'], { reason: null, status: null, by: null }, deps);
  assert.deepEqual(r!.blocks.map((b) => b.kind), ['email']);
  assert.equal(r!.skipped[0].kind, 'domain');
  assert.equal(blocks.rows.length, 1);
  assert.equal((await store.getLead(first.leadId!))!.status, 'new', '状態は変えない（選ばなかった）');
});

test('状態を変えずにブロックした申込：お客様への声かけ・社内リマインドの対象から外す', async () => {
  const { store, sent, deps, advanceDays } = setup();
  const first = await intakeLead(vendor({ kind: 'kaitori' }), deps);
  await setLeadStatus(first.leadId!, 'quoted', deps);
  await registerBlock(first.leadId!, ['email'], { reason: null, status: null, by: null }, deps);
  assert.equal((await store.getLead(first.leadId!))!.status, 'quoted');
  advanceDays(8);
  const n = sent.length;
  const r = await runFollowups(deps);
  assert.equal(r.followups, 0);
  assert.equal(r.digest, 0);
  assert.equal(sent.length, n);
});
