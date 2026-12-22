// ステップメール：対象の判定・時間帯・重複防止・段階の移り変わり・配信停止。送信はすべて偽物（数えるだけ）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NO_FACTS, dealOwner, type DealContract, type DealFacts } from '../lib/deal/core';
import { sampleDeal } from '../lib/deal/sample';
import { moveDealStage } from '../lib/deal/admin';
import { MemoryBlockStore } from '../lib/leads/blocks';
import { processDue, resendJob, runFollowups, setFollowupsStopped, setLeadStatus, type Deps } from '../lib/leads/pipeline';
import { MemoryStore } from '../lib/leads/store';
import type { SendResult, Transport } from '../lib/leads/transport';
import type { Lead } from '../lib/leads/types';
import { STEPS, inSendWindow, isDummyEmail, nextSendTime, type MailStage } from '../lib/step-mail/core';
import { planSteps, runStepMail, type StepEnv } from '../lib/step-mail/engine';
import { stepConfig } from '../lib/step-mail/live';
import { stepMail } from '../lib/step-mail/messages';
import { setOptout } from '../lib/step-mail/optout';
import { runStepSelfTest } from '../lib/step-mail/selftest';

const H = 3600_000; const DAY = 24 * H;
const START = new Date('2027-01-12T01:00:00Z'); // 10時（日本時間）
const SINCE = '2027-01-01T00:00:00Z';

function setup() {
  const s = {
    now: START, on: true, cap: 50, mails: [] as { to: string; subject: string; html: string; key?: string; headers?: Record<string, string> }[], result: { ok: true } as SendResult,
    contract: null as DealContract | null, facts: {} as Partial<DealFacts>, board: null as DealFacts['board'], boardCalls: 0,
  };
  const store = new MemoryStore();
  const tx: Transport = {
    async email(to, subject, html, o) { if (s.result.ok) s.mails.push({ to, subject, html, key: o?.idempotencyKey, headers: o?.headers }); return s.result; },
    opsEmail: () => null, slackConfigured: () => false, async slack() { return { ok: true }; }, gasConfigured: () => false, async gas() { return { ok: true }; }, async line() { return { ok: true }; }, site: () => 'https://buymo.test',
  };
  const env: StepEnv = {
    config: async () => ({ on: s.on, reason: s.on ? null : '停止', since: SINCE, cap: s.cap }),
    owner: async (l) => dealOwner(l, null), contracts: async (ls) => new Map(s.contract ? ls.map((l) => [l.id, s.contract!] as const) : []),
    facts: async () => ({ ...NO_FACTS, contract: s.contract, ...s.facts }), board: async () => { s.boardCalls++; return s.board; },
    links: (l) => ({ deal: `https://buymo.test/deal/${l.id}/open?t=x`, status: 'https://buymo.test/status', stop: `https://buymo.test/mail-stop/${l.id}?t=y`, stopPost: 'https://buymo.test/api/deal/stop?t=y' }),
  };
  const blocks = new MemoryBlockStore();
  const deps: Deps = { store, tx, now: () => s.now, step: env, blocks };
  let n = 0;
  const add = async (o: Partial<Lead> = {}, enteredAgo = 0) => {
    n++;
    const at = new Date(s.now.getTime() - enteredAgo);
    const l = await store.createLead({ kind: 'kaitori', name: `お客様${n}`, phone_norm: `0900000000${n}`, email_norm: `c${n}@mail.buymo.me`, user_id: null, summary: 'アクア', refs: [], ...o }, at);
    Object.assign(l, o);
    return l;
  };
  const run = () => runStepMail(deps, env);
  const why = async (l: Lead) => { const d = (await planSteps(deps, env)).rows.find((r) => r.lead.id === l.id)!.decision; return d.send ? `send:${d.stage}:${d.step.key}` : d.code; };
  return { s, store, deps, env, blocks, add, run, why, go: (ms: number) => { s.now = new Date(s.now.getTime() + ms); } };
}

test('時間帯：9〜19時だけ送り、夜間・早朝は次の9時へ', () => {
  const at = (t: string) => new Date(`2027-01-12T${t}:00+09:00`);
  assert.deepEqual(['08:59', '09:00', '18:59', '19:00', '00:00'].map((t) => inSendWindow(at(t))), [false, true, true, false, false]);
  assert.equal(nextSendTime(at('12:00')).getTime(), at('12:00').getTime());
  assert.equal(nextSendTime(at('03:00')).toISOString(), at('09:00').toISOString());
  assert.equal(nextSendTime(at('22:30')).toISOString(), new Date('2027-01-13T09:00:00+09:00').toISOString());
});

test('対象外：止めた・配信停止・対応中・終了・ブロック・試験用・始める前の案件', async () => {
  const x = setup();
  const cases: [string, Partial<Lead>][] = [
    ['stopped', { followups: { stopped_at: SINCE } }], ['optout', { followups: { optout_at: SINCE } }], ['handling', { status: 'contacted' }], ['handling', { status: 'in_review' }],
    ['lost', { status: 'lost' }], ['closed', { status: 'closed' }], ['blocked', { followups: { blocked: { block_id: 'b' } } }], ['no_email', { email_norm: null }],
    ['dummy', { email_norm: 'a@example.com' }], ['test', { name: '導線テスト' }], ['owner', { entries: 2 }], ['send:apply:d1', {}],
  ];
  for (const [want, o] of cases) assert.equal(await x.why(await x.add(o, DAY)), want, JSON.stringify(o));
  assert.equal(await x.why(await x.add({}, 20 * DAY)), 'before', '有効にする前からの案件');
  const old = await x.add({ status: 'quoted' }, 15 * DAY);
  assert.equal(await x.why(old), 'before');
  assert.equal((await planSteps(x.deps, x.env)).rows.length, x.store.leads.length);
  const haisha = await x.add({ kind: 'haisha' }, DAY);
  assert.ok(!(await planSteps(x.deps, x.env)).rows.some((r) => r.lead.id === haisha.id), '廃車は対象に入れない');
  assert.equal((await x.run()).sent, 1);
  assert.ok(isDummyEmail('a@x.test') && isDummyEmail('a@example.co.jp') && !isDummyEmail('a@gmail.com'));
});

test('ブロックの一覧：あとから登録された相手にも送らない。読めないときも送らない', async () => {
  const x = setup();
  const l = await x.add({}, DAY);
  await x.blocks.add({ kind: 'email', value: l.email_norm!, reason: null, source_lead_id: null, source_case_id: null, created_by: null }, x.s.now);
  assert.equal(await x.why(l), 'blocked');
  x.blocks.fail = true;
  assert.equal(await x.why(l), 'block_check');
  assert.equal((await x.run()).sent, 0);
});

test('配信停止は、同じメールの別の案件にも効く', async () => {
  const x = setup();
  const a = await x.add({ status: 'closed' }, DAY);
  const b = await x.add({ email_norm: a.email_norm }, DAY);
  assert.equal(await x.why(b), 'send:apply:d1');
  assert.equal(await setOptout(a.id, true, 'customer', x.deps), true);
  assert.equal(await x.why(b), 'optout');
  await setOptout(a.id, false, 'staff', x.deps);
  assert.equal(await x.why(b), 'send:apply:d1');
});

test('案件ボードのほうが進んでいる・確認できないときは送らない', async () => {
  const x = setup();
  const l = await x.add({}, DAY);
  for (const [b, want] of [[0, 'send:apply:d1'], [1, 'board_ahead'], [6, 'board_ahead'], [-1, 'board_ahead'], ['error', 'board_check']] as const) { x.s.board = b; assert.equal(await x.why(l), want); }
  await x.run();
  assert.equal(x.s.mails.length, 0);
  const calls = x.s.boardCalls;
  await x.add({}, 0);
  x.s.board = null; await x.why(l);
  assert.equal(x.s.boardCalls, calls + 1, '送る候補だけを確認する');
});

test('回数：段階ごとに決めた回だけ・同じ回は一度だけ。送りそびれた古い回は飛ばす', async () => {
  const x = setup();
  await x.add({ status: 'quoted' });
  const days: number[] = [];
  for (let d = 0; d <= 20; d++) { const before = x.s.mails.length; await x.run(); await x.run(); if (x.s.mails.length > before) days.push(d); assert.ok(x.s.mails.length - before <= 1); x.go(DAY); }
  assert.deepEqual(days, [2, 5]);
  const y = setup();
  const l = await y.add({}, 4 * DAY);
  assert.equal(await y.why(l), 'send:apply:d3');
  await y.run(); y.go(DAY); await y.run();
  assert.equal(y.s.mails.length, 1, '3日目を送ったら翌日の分は送らない');
  const z = setup();
  z.s.now = new Date('2027-02-01T01:00:00Z');
  assert.equal(await z.why(await z.add({}, 15 * DAY)), 'too_old');
});

test('段階が進んだら前の段階のメールは止まる（送信待ちも送らない）', async () => {
  const x = setup();
  const l = await x.add({}, DAY);
  x.s.result = { ok: false, error: 'Resend 500' };
  await x.run();
  assert.equal(x.store.jobs[0].status, 'failed');
  await setLeadStatus(l.id, 'quoted', x.deps);
  x.s.result = { ok: true };
  x.go(H);
  await processDue(x.deps);
  assert.equal(x.store.jobs[0].status, 'skipped');
  assert.equal(x.s.mails.length, 0);
});

test('契約 → 引渡し → 支払い → 完了：段階ごとに1通。完了のお礼を最後に、あとは送らない', async () => {
  const x = setup();
  const l = await x.add({ status: 'quoted' });
  const seen: string[] = [];
  for (const st of ['contract', 'handover', 'payment', 'done'] as const) {
    x.go(1000);
    await moveDealStage(x.deps, l.id, l.updated_at, st);
    seen.push(await x.why(l)); await x.run(); x.go(DAY);
  }
  assert.deepEqual(seen, ['send:contract:d0', 'send:handover:d0', 'send:payment:d0', 'send:done:d0']);
  assert.equal(x.s.mails.length, 4);
  assert.match(x.s.mails[3].subject, /お取引が完了しました/);
  for (let d = 0; d < 20; d++) { await x.run(); await x.run(); x.go(DAY); }
  assert.equal(x.s.mails.length, 4, '完了のお礼は1通だけ');
});

test('完了のお礼：支払いまで進んだ案件だけ。止めた・配信停止・始める前・日がたった完了には送らない', async () => {
  const done = (o: Record<string, unknown> = {}) => ({ status: 'closed' as const, followups: { deal: { stage: 'done', stage_at: SINCE }, ...o } });
  const x = setup();
  assert.equal(await x.why(await x.add(done(), H)), 'send:done:d0');
  assert.equal(await x.why(await x.add({ status: 'closed', followups: { deal: { stage: 'payment' } } }, H)), 'send:done:d0', '一元管理の画面で完了にした');
  assert.equal(await x.why(await x.add({ status: 'closed', followups: { deal: { stage: 'handover' } } }, H)), 'closed', '支払いの記録がない');
  assert.equal(await x.why(await x.add({ status: 'closed' }, H)), 'closed');
  assert.equal(await x.why(await x.add(done({ stopped_at: SINCE }), H)), 'stopped');
  assert.equal(await x.why(await x.add(done({ optout_at: SINCE }), H)), 'optout');
  assert.equal(await x.why(await x.add({ ...done(), name: '導線テスト' }, H)), 'test');
  assert.equal(await x.why(await x.add(done(), 4 * DAY)), 'too_old');
  assert.equal(await x.why(await x.add(done(), 12 * DAY)), 'before');
});

test('開始日時：定期処理が初めて動いた日時・設定・決まった日のうち、いちばん遅いもの', () => {
  const env = {};
  assert.equal(Date.parse(stepConfig(null, env, new Date('2027-03-01T00:00:00Z')).since), Date.parse('2027-03-01T00:00:00Z'));
  assert.equal(Date.parse(stepConfig(null, env, new Date('2026-12-01T00:00:00Z')).since), Date.parse('2026-12-23T00:00:00+09:00'));
  assert.equal(Date.parse(stepConfig({ mode: 'on', since: '2027-04-01T00:00:00Z' }, env, new Date('2027-03-01T00:00:00Z')).since), Date.parse('2027-04-01T00:00:00Z'));
});

test('リマインドは、お客様の手続きが残っているときだけ', async () => {
  const x = setup();
  const l = await x.add({ status: 'won' });
  await x.run();
  x.go(2 * DAY);
  l.followups = { deal: { docs: Object.fromEntries(['joto', 'ininjo', 'inkan', 'shaken', 'tax', 'jibai', 'recycle'].map((k) => [k, 'ok'])) } };
  assert.equal(await x.why(l), 'waiting_buymo');
  l.followups = {};
  assert.equal(await x.why(l), 'send:contract:d2');
});

test('契約書を送ったばかりなら、契約の1通目は重ねない。引渡しは前日に知らせ、当日以降は送らない', async () => {
  const x = setup();
  const l = await x.add({ status: 'won' });
  x.s.contract = { id: 'c', status: 'sent', sent_at: x.s.now.toISOString(), completed_at: null, price: 1, deposit: 0, pay_due_text: null, handover_text: null, agreed: false };
  assert.equal(await x.why(l), 'contract_mail');
  x.s.contract = null;
  l.followups = { deal: { stage: 'handover', stage_at: x.s.now.toISOString(), handover_on: '2027-01-14' } };
  assert.equal(await x.why(l), 'send:handover:d0');
  await x.run(); x.go(DAY);
  assert.equal(await x.why(l), 'send:handover:eve');
  await x.run(); x.go(DAY);
  assert.equal(await x.why(l), 'handover_day');
  assert.equal(x.s.mails.length, 2);
  assert.match(x.s.mails[1].subject, /明日/);
});

test('提示にお客様が返事をした・出品の流れに進んだ案件には送らない', async () => {
  const x = setup();
  const l = await x.add({ status: 'quoted' }, 2 * DAY);
  x.s.facts = { journey: { choice: null, listing: false } }; assert.equal(await x.why(l), 'send:quote:d2');
  x.s.facts = { journey: { choice: 'consult', listing: false } }; assert.equal(await x.why(l), 'answered');
  x.s.facts = { journey: { choice: 'challenge', listing: true } }; assert.equal(await x.why(l), 'listing');
});

test('1日の上限：同じ宛先は1日1通、全体の上限を超えた分は翌日へ', async () => {
  const x = setup();
  const a = await x.add({}, DAY);
  const b = await x.add({ email_norm: a.email_norm }, DAY);
  await x.run();
  assert.equal(x.s.mails.length, 1);
  assert.ok([await x.why(a), await x.why(b)].includes('today'));
  const y = setup(); y.s.cap = 2;
  for (let i = 0; i < 4; i++) await y.add({}, DAY);
  assert.equal((await y.run()).sent, 2);
  assert.equal((await y.run()).sent, 0);
  y.go(DAY);
  assert.equal((await y.run()).sent, 2);
});

test('止めているとき・夜間・ドライランは送らず、記録も作らない', async () => {
  const x = setup();
  await x.add({}, DAY);
  const dry = await runStepMail(x.deps, x.env, { dry: true });
  assert.equal(dry.targets, 1); assert.equal(dry.mode, 'dry');
  x.s.on = false; assert.equal((await x.run()).mode, 'off');
  x.s.on = true; x.go(12 * H); assert.equal((await x.run()).mode, 'night');
  assert.equal(x.store.jobs.length, 0); assert.equal(x.s.mails.length, 0);
});

test('失敗分の再送が夜間に回ってきたら、回数に数えず朝9時まで待つ', async () => {
  const x = setup();
  await x.add({}, DAY);
  x.s.result = { ok: false, error: 'Resend 500' };
  await x.run();
  x.s.result = { ok: true };
  x.go(12 * H); // 22時
  await processDue(x.deps);
  const j = x.store.jobs[0];
  assert.equal(j.status, 'pending'); assert.equal(j.attempts, 1); assert.equal(j.next_attempt_at, '2027-01-13T00:00:00.000Z');
  assert.equal(x.s.mails.length, 0);
  x.go(11 * H);
  await processDue(x.deps);
  assert.equal(x.s.mails.length, 1);
});

test('定期処理が同時に2つ動いても1通だけ。送信には固定の印と配信停止のヘッダーが付く', async () => {
  const x = setup();
  await x.add({}, DAY);
  await Promise.all([x.run(), x.run(), x.run()]);
  assert.equal(x.s.mails.length, 1);
  assert.equal(x.s.mails[0].key, `step-mail-${x.store.jobs[0].id}`);
  assert.match(x.s.mails[0].headers!['List-Unsubscribe'], /api\/deal\/stop/);
  // 失敗した1件を2つの処理が同時に再送しても1通
  const y = setup(); await y.add({}, DAY);
  y.s.result = { ok: false, error: 'x' }; await y.run(); y.s.result = { ok: true }; y.go(H);
  await Promise.all([processDue(y.deps), processDue(y.deps)]);
  assert.equal(y.s.mails.length, 1);
});

test('担当者の停止は送信待ちにも効き、管理画面の「再送」でも対象外には送らない', async () => {
  const x = setup();
  const l = await x.add({}, DAY);
  x.s.result = { ok: false, error: 'x' }; await x.run(); x.s.result = { ok: true };
  await setFollowupsStopped(l.id, true, x.deps);
  assert.equal(x.store.jobs[0].status, 'skipped');
  assert.equal(await resendJob(x.store.jobs[0].id, x.deps), 'skipped');
  assert.equal(x.s.mails.length, 0);
});

test('これまでの声かけメールと二重に送らない・始める前に提示した案件へまとめて送らない', async () => {
  const x = setup();
  await x.add({ status: 'quoted' }, 2 * DAY);
  await x.add({ status: 'quoted' }, 14 * DAY);
  await x.add({ status: 'quoted', kind: 'haisha' }, 14 * DAY);
  const haisha = await x.add({ status: 'quoted', kind: 'haisha' }, 2 * DAY);
  await runFollowups(x.deps);
  assert.deepEqual(x.store.jobs.filter((j) => j.kind === 'followup_email').map((j) => j.lead_id), [haisha.id]);
  const y = setup(); y.s.on = false;
  await y.add({ status: 'quoted' }, 2 * DAY);
  await y.add({ status: 'quoted' }, 14 * DAY);
  await runFollowups(y.deps);
  assert.equal(y.s.mails.length, 1, '止めているときは従来の声かけに戻る（過去の案件には送らない）');
  const z = setup(); z.env.config = async () => { throw new Error('db'); };
  await z.add({ status: 'quoted' }, 2 * DAY);
  await runFollowups(z.deps);
  assert.equal(z.s.mails.length, 0, '設定を確かめられないときは送らない');
});

test('設定：本番以外・環境変数・管理画面で止まり、再開したら以後の案件だけ', () => {
  const prod = { VERCEL_ENV: 'production' };
  assert.equal(stepConfig(null, prod).on, true);
  assert.equal(stepConfig(null, {}).on, false);
  assert.equal(stepConfig(null, { VERCEL_ENV: 'preview' }).on, false);
  assert.equal(stepConfig({ mode: 'on' }, { ...prod, STEP_MAIL_MODE: 'off' }).on, false);
  assert.equal(stepConfig({ mode: 'off' }, prod).on, false);
  assert.equal(stepConfig({ mode: 'on', since: '2027-05-01T00:00:00Z' }, prod).since, '2027-05-01T00:00:00Z');
  assert.equal(stepConfig({ mode: 'on', since: '2020-01-01T00:00:00Z' }, prod).since, stepConfig(null, prod).since, '始めた日より前には戻らない');
});

test('文面：段階・次にやること・期限・金額・リンク・連絡先・配信停止がそろい、入力文字は無害化する', () => {
  for (const st of Object.keys(STEPS) as MailStage[]) for (const s of STEPS[st]) {
    const v = sampleDeal(st, START).view;
    const m = stepMail(v, st, s.key, { name: '<b>x', links: { deal: 'https://d.test/deal', status: 'https://d.test/status', stop: 'https://d.test/mail-stop' } });
    for (const w of ['今の段階', ...(st === 'done' ? ['今後のご案内', 'ありがとうございました'] : ['次にやること', v.action.title]), 'https://d.test/deal', 'https://d.test/status', '050-1721-5674', 'https://lin.ee/', 'https://d.test/mail-stop', '&lt;b&gt;x 様']) assert.ok(m.html.includes(w), `${st}:${s.key} ${w}`);
    if (st !== 'apply' && st !== 'done') assert.ok(m.html.includes('期限') && m.html.includes('金額'), `${st}:${s.key}`);
    assert.ok(!m.html.includes('undefined') && !m.html.includes('/deal-contact'));
    assert.match(m.subject, /導線テスト/);
  }
});

test('自己点検がすべて通る', async () => {
  const r = await runStepSelfTest();
  assert.deepEqual(r.checks.filter((c) => !c.ok), []);
});

test('自動送信を始めた日：それより前に段階へ入った案件がたくさんあっても1通も送らず、始めたあとの案件だけに送る', async () => {
  const x = setup();
  const start = x.s.now; // 定期処理が初めて動いた日時
  x.env.config = async () => stepConfig(null, { VERCEL_ENV: 'production' }, start);
  for (let i = 0; i < 30; i++) await x.add(i % 2 ? { status: 'quoted' } : {}, (i % 10) * DAY + 1000);
  for (let d = 0; d < 7; d++) { assert.equal((await x.run()).sent, 0); x.go(DAY); }
  assert.equal(x.store.jobs.length, 0, '送信待ちにも入れない');
  const fresh = await x.add({}, DAY);
  await x.run();
  assert.deepEqual(x.s.mails.map((m) => m.to), [fresh.email_norm]);
});
