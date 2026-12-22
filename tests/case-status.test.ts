import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boardCase, last4, lookupByNumber, lookupStatus, siteCase, stepOf } from '../lib/case-status';

test('電話番号の下4桁・ステージの位置', () => {
  assert.equal(last4('090-1234-5678'), '5678');
  assert.equal(last4('０９０１２３４５６７８'), '5678');
  assert.equal(stepOf('査定中'), 1);
  assert.equal(stepOf('完了'), 6);
  assert.equal(stepOf('見送り'), -1);
});

test('案件ボードの案件：内部情報（電話・メモ）は返さない・査定額は提示後だけ', () => {
  const c = boardCase({ id: 'CS-7003', date: '2026/12/11', stage: '査定中', amount: 500000, genre: '車買取（買取LP・軽自動車）｜ホンダ N-BOX', car: null, ...({ tel: '090-1234-5678', memo: '社内メモ' } as object) });
  assert.deepEqual(c, { kind: 'board', id: 'CS-7003', date: '2026/12/11', stage: '査定中', step: 1, title: '車買取（買取LP・軽自動車）', amount: null });
  assert.equal(boardCase({ id: 'CS-1', stage: '査定額提示', amount: 650000 })?.amount, 650000);
});

test('サイトの査定受付：状態の対応と提示額', () => {
  const s = siteCase({ id: 'abcdef12-0000', created_at: '2026-12-11T00:00:00Z', status: 'completed', maker: 'トヨタ', model: 'プリウス', year: 2018, contact_phone: '0900000000', price_low: 600000, price_high: 700000 });
  assert.equal(s.stage, '査定額提示');
  assert.deepEqual(s.range, { low: 600000, high: 700000 });
});

test('旧方式のメール＋下4桁・受付番号＋電話では照会できない', async () => {
  assert.deepEqual(await lookupStatus('taro@example.com', '5678'), { ok: false, reason: 'badpw' });
  assert.deepEqual(await lookupByNumber('WB-00012', '09012345678'), { ok: false, reason: 'badpw' });
});
