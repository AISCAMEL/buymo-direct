import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRICING_DEFAULTS, tierFee, mergePricingConfig } from '../lib/pricing-config';
import { sellerSideFee, escrowFee } from '../lib/fees';

test('ダイレクト成約手数料：50万未満1万／〜100万2万／〜200万3万／200万以上5万', () => {
  const t = PRICING_DEFAULTS.directSaleFeeTiers;
  assert.equal(tierFee(499_999, t), 10000);
  assert.equal(tierFee(500_000, t), 20000);
  assert.equal(tierFee(1_999_999, t), 30000);
  assert.equal(tierFee(2_000_000, t), 50000);
  assert.equal(tierFee(0, t), 0);
});

test('本部紹介料：30万未満1万／〜100万2万／〜200万3万／200万以上5万', () => {
  const t = PRICING_DEFAULTS.hqReferralFeeTiers;
  assert.equal(tierFee(299_999, t), 10000);
  assert.equal(tierFee(300_000, t), 20000);
  assert.equal(tierFee(2_500_000, t), 50000);
});

test('売り手側の手数料：加盟店の車は成約手数料、個人はエスクロー手数料', () => {
  const cfg = PRICING_DEFAULTS;
  assert.equal(sellerSideFee(800_000, cfg, true), 20000);
  assert.equal(sellerSideFee(800_000, cfg, false), escrowFee(800_000, cfg));
});

test('保存済み設定に新しい項目が無くても既定値で補う', () => {
  const c = mergePricingConfig({ loanRate: 0.04 });
  assert.equal(c.directSaleFeeTiers.length, 4);
  assert.equal(c.advanceCommissionRate, 0.5);
});
