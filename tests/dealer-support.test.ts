import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDecision, expectedProfit, isMissingTable } from '../lib/dealer-support';

test('査定ジャッジと立て替えで選べる判断が違う', () => {
  assert.ok(isDecision('judge', 'adjusted'));
  assert.ok(!isDecision('judge', 'approved'));
  assert.ok(isDecision('advance', 'approved'));
  assert.ok(!isDecision('advance', 'pending'));
});

test('見込み粗利は本部の判断額を優先', () => {
  assert.equal(expectedProfit({ expected_sale: 1000000, self_price: 800000, hq_amount: null }), 200000);
  assert.equal(expectedProfit({ expected_sale: 1000000, self_price: 800000, hq_amount: 750000 }), 250000);
  assert.equal(expectedProfit({ expected_sale: null, self_price: 800000, hq_amount: null }), null);
});

test('テーブル未作成のエラーを見分ける', () => {
  assert.ok(isMissingTable({ code: '42P01' }));
  assert.ok(isMissingTable({ message: "Could not find the table 'public.dealer_support_requests'" }));
  assert.ok(!isMissingTable({ code: '23505', message: 'duplicate' }));
});
