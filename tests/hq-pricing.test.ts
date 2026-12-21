import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialLadder, hqQuote, quoteDefaults, quoteSummary } from '../lib/hq-pricing';

const base = { ai_price_low: 1_530_000, ai_price_high: 1_790_000, ai_retail_low: 1_800_000, ai_retail_high: 2_200_000, price_low: null, price_high: null };

test('初回AIのはしごを申し込み時の金額から作る', () => {
  const l = initialLadder(base)!;
  assert.equal(l.market, 2_000_000);
  assert.ok(l.direct > l.ai && l.ai > l.guarantee);
});

test('提示前は初回AIを初期値にし、提示後は本部の金額を使う', () => {
  assert.equal(quoteDefaults(base)!.direct, initialLadder(base)!.direct);
  const quoted = { ...base, price_low: 1_600_000, price_high: 1_700_000, hq_direct: 1_950_000, hq_market: 2_050_000, hq_guarantee: 1_500_000, hq_comment: '記録簿ありで上げました' };
  const q = hqQuote(quoted, new Date('2027-04-01T00:00:00+09:00'))!;
  assert.equal(q.direct, 1_950_000);
  assert.equal(q.escrowFee, 39_800); // 売り手（個人）のエスクロー手数料：200万円まで各39,800円（通常料金）
  assert.equal(q.escrowNet, 1_950_000 - 39_800);
  const qc = hqQuote(quoted, new Date('2027-03-31T23:59:59+09:00'))!;
  assert.equal(qc.escrowFee, 19_900); // リリースキャンペーン中（2027年3月31日まで）は半額
  assert.equal(qc.escrowNet, 1_950_000 - 19_900);
  assert.ok(quoteSummary('2019年 トヨタ プリウス', q).includes('記録簿ありで上げました'));
});
