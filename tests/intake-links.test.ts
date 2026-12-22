// 申込 → 受付一覧 → 元の受付 → お客様の画面のつながり（純粋な関数とメモリ上の保存先だけ。DB・外部送信なし）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickHaishaOffer } from '../lib/haisha-offer';
import { flagsForStatus, statusAfterFlag } from '../lib/haisha-status';
import { appraisalStatusFor, contactStatusFor, haishaStatusFor, omakaseStatusFor, orphanedByDelete, sourceRefs } from '../lib/leads/source-status';
import { nextStatuses } from '../lib/ops-core/types';
import { guaranteeOf } from '../lib/buyback';
import { looseNumber } from '../lib/appraisal-input';
import { sameContent } from '../lib/appraisal-dedupe';
import { mergeCases, type StatusCase } from '../lib/case-status';
import { appraisalBadge, appraisalDisplay } from '../lib/appraisal-display';
import { intakeAccepted, intakeLead } from '../lib/leads/pipeline';
import { MemoryStore } from '../lib/leads/store';
import type { Transport } from '../lib/leads/transport';
import type { LeadInput } from '../lib/leads/types';

test('廃車の提示額：LPで見せた額と同じ額を使い、画面から届いた額そのものは信用しない', () => {
  assert.deepEqual(pickHaishaOffer(20000, 45000, 45000), { offer: 45000, mismatch: false });
  assert.deepEqual(pickHaishaOffer(20000, 45000, 20000), { offer: 20000, mismatch: false }, '調査が間に合わず価格表の額を見せたとき');
  assert.deepEqual(pickHaishaOffer(20000, null, null), { offer: 20000, mismatch: false });
  assert.deepEqual(pickHaishaOffer(20000, 45000, 9990000), { offer: 20000, mismatch: true });
});

test('廃車：入金済と入金の印がそろう', () => {
  assert.deepEqual(flagsForStatus('paid'), { paid: true });
  assert.deepEqual(flagsForStatus('arranged'), {});
  const row = { status: 'picked_up' as const, paid: false, erased: false, refunded: false };
  assert.equal(statusAfterFlag(row, 'paid', true), 'paid');
  assert.equal(statusAfterFlag({ ...row, status: 'erased', erased: true }, 'paid', true), 'erased', '後戻りしない');
  assert.equal(statusAfterFlag({ ...row, status: 'paid', paid: true }, 'paid', false), 'picked_up');
  assert.equal(statusAfterFlag({ ...row, status: 'refunded', paid: true, refunded: true }, 'refunded', false), 'paid');
  assert.equal(statusAfterFlag({ ...row, status: 'cancelled' }, 'paid', true), 'cancelled');
});

test('受付一覧の状態 → 元の受付の状態', () => {
  assert.equal(appraisalStatusFor('lost', 'completed', true), 'lost');
  assert.equal(appraisalStatusFor('in_review', 'completed', true), null, '提示済みの金額を消さない');
  assert.equal(appraisalStatusFor('in_review', 'pending', false), 'in_review');
  assert.equal(appraisalStatusFor('quoted', 'lost', true), 'completed', '見送りを取り消すと提示が戻る');
  assert.equal(haishaStatusFor('lost', 'paid'), null, '入金後はキャンセルにしない');
  assert.equal(haishaStatusFor('won', 'assessing'), 'arranged');
  assert.equal(haishaStatusFor('closed', 'arranged'), null);
  assert.equal(contactStatusFor('closed'), 'resolved');
  assert.equal(omakaseStatusFor('lost', nextStatuses('omakase', 'new')), 'withdrawn');
  assert.equal(omakaseStatusFor('won', nextStatuses('omakase', 'new')), null, '順番を飛ばさない');
});

test('元の受付：同じものは1回・案件ボードは除く／全部削除されたときだけ片付ける', () => {
  const at = '2026-12-21T00:00:00Z';
  const refs = [{ table: 'contact_messages', id: 'a' }, { table: 'contact_messages', id: 'a' }, { table: 'board', id: 'CS-1' }, { table: 'appraisal_requests', id: 'b' }].map((r) => ({ ...r, source: '', at }));
  assert.equal(sourceRefs(refs).length, 2);
  assert.equal(orphanedByDelete(refs, 'contact_messages', new Set(['a'])), false);
  assert.equal(orphanedByDelete(refs.slice(0, 3), 'contact_messages', new Set(['a'])), true);
});

test('買取保証額：提示した保証額が最優先', () => {
  assert.equal(guaranteeOf({ hq_guarantee: 700000, price_low: 800000, price_high: 900000 }, 1000000, 1000000), 700000);
  assert.equal(guaranteeOf({ hq_guarantee: null, price_low: 800000, price_high: 900000 }, 1000000, 1000000), 770000);
  assert.equal(guaranteeOf(null, 1000000, 1000000), 900000);
});

test('手入力の数字：「,」・全角・km・万を読み、読めないものは NaN', () => {
  for (const v of ['62,000', '６２０００', '62000km', '6.2万km', '62，000']) assert.equal(looseNumber(v), 62000, v);
  assert.equal(looseNumber('2018年'), 2018);
  assert.equal(looseNumber(''), null);
  assert.ok(Number.isNaN(looseNumber('平成30')));
});

test('送り直しの判定：jsonb のキーの順番は無視し、1項目でも違えば別の申込', () => {
  const row = { maker: 'トヨタ', notes: null, diagnosis: { a: '1', b: '2' }, status: 'pending' };
  const saved = { id: 'x', maker: 'トヨタ', notes: null, diagnosis: { b: '2', a: '1' }, status: 'in_review' };
  assert.equal(sameContent(row, saved, ['status']), true);
  assert.equal(sameContent({ ...row, maker: 'ホンダ' }, saved, ['status']), false);
});

test('/status：同じ申込は1件にまとめ、進んでいるほうを出す。複数台は両方出す', () => {
  const b: StatusCase = { kind: 'board', id: 'CS-1', date: '', stage: '新規受付', step: 0, title: 'x', amount: null };
  const s = (id: string): { appraisalId: string; c: StatusCase } => ({ appraisalId: id, c: { kind: 'site', id, date: '', stage: '査定額提示', step: 2, title: 'トヨタ', range: { low: 1, high: 2 } } });
  const ref = (table: string, id: string) => ({ table, id });
  const one = mergeCases([b], [s('a')], [[ref('board', 'CS-1'), ref('appraisal_requests', 'a')]]);
  assert.equal(one.length, 1);
  assert.equal(one[0].id, 'CS-1'); assert.equal(one[0].stage, '査定額提示'); assert.deepEqual(one[0].range, { low: 1, high: 2 });
  assert.equal(mergeCases([b], [s('a'), s('b')], [[ref('board', 'CS-1'), ref('appraisal_requests', 'a'), ref('appraisal_requests', 'b')]]).length, 3);
  assert.equal(mergeCases([b], [s('a')], []).length, 2);
});

test('マイページ：見送り・成約の査定は「申請受付中」に戻らない', () => {
  const r = { ai_price_low: null, ai_price_high: null, price_low: 600000, price_high: 700000 };
  const d = appraisalDisplay({ ...r, status: 'lost' });
  assert.equal(d.kind, 'ended'); assert.equal(appraisalBadge(d).label, '見送り');
  assert.equal(appraisalBadge(appraisalDisplay({ ...r, status: 'won' })).label, 'ご成約');
});

const tx = (ok: boolean): Transport => ({
  async email() { return { ok }; }, opsEmail: () => 'ops@example.test', slackConfigured: () => true, async slack() { return { ok }; },
  gasConfigured: () => true, async gas() { return { ok }; }, async line() { return { ok }; }, site: () => 'https://buymo.test',
});
const lead = (o: Partial<LeadInput>): LeadInput => ({ kind: 'contact', entry: '導線テスト', name: '導線テスト', phone: '090-0000-1234', email: 'test@example.test', summary: 'x', lines: [], customerLines: [], ref: { table: 'contact_messages', id: 'c1' }, register: false, ...o });

test('おまかせ出品とお問い合わせは別の案件（どちらにも自動返信）。同じ種類の2回目はまとまる', async () => {
  const deps = { store: new MemoryStore(), tx: tx(true), now: () => new Date('2026-12-21T03:00:00Z') };
  const c = await intakeLead(lead({}), deps);
  const o = await intakeLead(lead({ ref: { table: 'ops_applications', id: 'o1' } }), deps);
  assert.notEqual(o.leadId, c.leadId);
  assert.ok(o.jobs.some((j) => j.kind === 'autoreply_email' && j.status === 'sent'));
  assert.equal((await intakeLead(lead({ ref: { table: 'contact_messages', id: 'c2' } }), deps)).leadId, c.leadId);
});

test('保存も通知もできなかった申込は「受け付けた」にしない', async () => {
  const store = new MemoryStore(); store.ready = async () => false;
  const run = (ok: boolean) => intakeLead(lead({}), { store, tx: tx(ok), now: () => new Date() });
  assert.equal(intakeAccepted(await run(false)), false);
  assert.equal(intakeAccepted(await run(true)), true);
  assert.equal(intakeAccepted(null), false);
});
