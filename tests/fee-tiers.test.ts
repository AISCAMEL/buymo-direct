import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRICING_DEFAULTS, tierFee, mergePricingConfig } from '../lib/pricing-config';
import { sellerSideEscrowFee } from '../lib/fees';

test('加盟店の別表（ダイレクト成約手数料）は従来のまま：50万未満1万／〜100万2万／〜200万3万／200万以上5万', () => {
  const t = PRICING_DEFAULTS.directSaleFeeTiers;
  assert.deepEqual(t, [
    { max: 500_000, fee: 10_000 },
    { max: 1_000_000, fee: 20_000 },
    { max: 2_000_000, fee: 30_000 },
    { max: null, fee: 50_000 },
  ]);
  // 境界（max 未満が下の区分）
  assert.equal(tierFee(499_999, t), 10000);
  assert.equal(tierFee(500_000, t), 20000);
  assert.equal(tierFee(999_999, t), 20000);
  assert.equal(tierFee(1_000_000, t), 30000);
  assert.equal(tierFee(1_999_999, t), 30000);
  assert.equal(tierFee(2_000_000, t), 50000);
  assert.equal(tierFee(0, t), 0);
  // 保存データにあればそれを使い、エスクロー手数料の変更・キャンペーンの影響を受けない
  const saved = mergePricingConfig({ directSaleFeeTiers: t, escrowFeeCampaign: { enabled: false, endDate: '2027-03-31', name: 'x', tiers: [] } as never });
  assert.deepEqual(saved.directSaleFeeTiers, t);
});

test('本部紹介料：30万未満1万／〜100万2万／〜200万3万／200万以上5万', () => {
  const t = PRICING_DEFAULTS.hqReferralFeeTiers;
  assert.equal(tierFee(299_999, t), 10000);
  assert.equal(tierFee(300_000, t), 20000);
  assert.equal(tierFee(2_500_000, t), 50000);
});

test('売り手側のエスクロー手数料：個人の出品は買い手と同額、加盟店の出品は現行のまま0円', () => {
  const after = new Date('2027-04-01T00:00:00+09:00');
  assert.equal(sellerSideEscrowFee(1_380_000, PRICING_DEFAULTS, false, true, after), 39_800);
  assert.equal(sellerSideEscrowFee(1_380_000, PRICING_DEFAULTS, true, true, after), 0);
  assert.equal(sellerSideEscrowFee(5_000_000, PRICING_DEFAULTS, true, true, after), 0);
});

test('保存済み設定に新しい項目が無くても既定値で補う', () => {
  const c = mergePricingConfig({ loanRate: 0.04 });
  assert.equal(c.directSaleFeeTiers.length, 4);
  assert.equal(c.advanceCommissionRate, 0.5);
});
