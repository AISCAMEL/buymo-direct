import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRICING_DEFAULTS, franchiseMonthlyBreakdown, mergePricingConfig } from '../lib/pricing-config';
import { computeFranchiseFee } from '../lib/franchise';
import { DEFAULT_SETTINGS, undecided } from '../lib/ops-core/config';

// 加盟店の確定条件：加盟金 550,000円（税別）・保証金 100,000円（税込）・月額 55,000円（税別、システム料22,000円含む）。
// 出品料・成約手数料は別途（金額・率は未指定）。

test('料金設定の既定：加盟金・保証金・システム利用料', () => {
  assert.equal(PRICING_DEFAULTS.joiningFee, 550_000);
  assert.equal(PRICING_DEFAULTS.franchiseDeposit, 100_000);
  assert.equal(PRICING_DEFAULTS.franchiseSystemFee, 22_000);
});

test('加盟店の月額＝会費＋システム利用料＝55,000円（システム利用料は内数・二重計上しない）', () => {
  const b = franchiseMonthlyBreakdown(PRICING_DEFAULTS);
  assert.deepEqual(b, { membership: 33_000, system: 22_000, total: 55_000 });
  // 保存済みの設定に新しい項目が無くても既定で補う
  const merged = mergePricingConfig({ membershipMonthlyFee: 33_000 });
  assert.equal(franchiseMonthlyBreakdown(merged).total, 55_000);
});

test('加盟金の請求額は税別のまま記録（銀行振込は上乗せなし）', () => {
  assert.deepEqual(computeFranchiseFee(550_000, 0.036, 'invoice'), { joiningFee: 550_000, surcharge: 0, total: 550_000 });
});

test('/admin/ops：加盟金・月額は確定、出品料・成約手数料は別途（金額・率は未指定）', () => {
  const u = undecided(DEFAULT_SETTINGS).find((x) => x.key === 'franchise_fees');
  assert.ok(u);
  const text = `${u!.label} ${u!.note}`;
  assert.match(text, /出品料・成約手数料は別途（金額・率は未指定）/);
  assert.match(text, /加盟金 550,000円（税別）/);
  assert.match(text, /保証金 100,000円（税込）/);
  assert.match(text, /月額 55,000円（税別・システム利用料22,000円を含む）/);
  assert.match(text, /確定済み/);
  assert.doesNotMatch(text, /加盟金・月額・成約手数料）は未確定|加盟金・保証金・月額）/);
});

test('公開の加盟案内（/franchise）と申込フォームに金額・旧条件を出さない', () => {
  for (const f of ['app/franchise/page.tsx', 'components/FranchiseApplyForm.tsx']) {
    const src = readFileSync(f, 'utf8');
    assert.doesNotMatch(src, /cfg\.joiningFee|cfg\.membershipMonthlyFee|cfg\.franchiseDeposit|cfg\.auctionListingFee/, f);
    assert.doesNotMatch(src, /33000|33,000|利益に対して 3%|¥10,000\/台/, f);
  }
});
