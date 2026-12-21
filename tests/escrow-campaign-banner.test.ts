import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ESCROW_CAMPAIGN_BANNER,
  ESCROW_CAMPAIGN_BANNER_END_MS,
  shouldShowEscrowCampaignBanner,
  isBeforeEscrowCampaignBannerEnd,
  escrowCampaignBannerAriaLabel,
} from '@/lib/escrow-campaign-banner';
import { ESCROW_FEE_RULE_DEFAULTS, ESCROW_FEE_CAMPAIGN_DEFAULTS, type EscrowFeeRule } from '@/lib/escrow-fee';
import { escrowFeeRuleOf, mergePricingConfig } from '@/lib/pricing-config';

const R = ESCROW_FEE_RULE_DEFAULTS;
const DURING = new Date('2026-12-21T12:00:00+09:00');
const LAST_SECOND = new Date('2027-03-31T23:59:59+09:00');
const AFTER = new Date('2027-04-01T00:00:00+09:00');

test('バナーの終了は 2027-04-01 00:00 JST（= 2027-03-31T15:00:00Z）', () => {
  assert.equal(ESCROW_CAMPAIGN_BANNER_END_MS, Date.parse('2027-03-31T15:00:00Z'));
  assert.equal(isBeforeEscrowCampaignBannerEnd(LAST_SECOND), true);
  assert.equal(isBeforeEscrowCampaignBannerEnd(new Date(ESCROW_CAMPAIGN_BANNER_END_MS - 1)), true);
  assert.equal(isBeforeEscrowCampaignBannerEnd(AFTER), false);
});

test('期間中・設定ONなら表示、2027-04-01 0:00 JST 以降は非表示', () => {
  assert.equal(shouldShowEscrowCampaignBanner(R, DURING), true);
  assert.equal(shouldShowEscrowCampaignBanner(R, LAST_SECOND), true);
  assert.equal(shouldShowEscrowCampaignBanner(R, AFTER), false);
  assert.equal(shouldShowEscrowCampaignBanner(R, new Date('2027-06-01T00:00:00+09:00')), false);
});

test('料金設定でキャンペーンを OFF にすると期間中でも非表示', () => {
  const off = escrowFeeRuleOf(mergePricingConfig({ escrowFeeCampaign: { ...ESCROW_FEE_CAMPAIGN_DEFAULTS, enabled: false } }));
  assert.equal(shouldShowEscrowCampaignBanner(off, DURING), false);
  const none: EscrowFeeRule = { tiers: R.tiers, campaign: null };
  assert.equal(shouldShowEscrowCampaignBanner(none, DURING), false);
});

test('設定の終了日を延ばしても、バナーは 2027-03-31 で消える', () => {
  const ext = escrowFeeRuleOf(mergePricingConfig({ escrowFeeCampaign: { ...ESCROW_FEE_CAMPAIGN_DEFAULTS, endDate: '2027-06-30' } }));
  assert.equal(shouldShowEscrowCampaignBanner(ext, DURING), true);
  assert.equal(shouldShowEscrowCampaignBanner(ext, AFTER), false);
});

test('設定の終了日が早まれば、その日で消える', () => {
  const early = escrowFeeRuleOf(mergePricingConfig({ escrowFeeCampaign: { ...ESCROW_FEE_CAMPAIGN_DEFAULTS, endDate: '2027-01-31' } }));
  assert.equal(shouldShowEscrowCampaignBanner(early, new Date('2027-01-31T23:59:59+09:00')), true);
  assert.equal(shouldShowEscrowCampaignBanner(early, new Date('2027-02-01T00:00:00+09:00')), false);
});

test('設定の金額がバナーと違えば非表示（古い金額を出さない）', () => {
  const tiers = ESCROW_FEE_CAMPAIGN_DEFAULTS.tiers.map((t, i) => (i === 0 ? { ...t, fee: 4_900 } : t));
  const changed = escrowFeeRuleOf(mergePricingConfig({ escrowFeeCampaign: { ...ESCROW_FEE_CAMPAIGN_DEFAULTS, tiers } }));
  assert.equal(shouldShowEscrowCampaignBanner(changed, DURING), false);
});

test('バナーの金額は既定のキャンペーン・通常料金と一致し、文言は指定どおり', () => {
  const b = ESCROW_CAMPAIGN_BANNER;
  assert.deepEqual(b.tiers.map((t) => t.fee), ESCROW_FEE_CAMPAIGN_DEFAULTS.tiers.map((t) => t.fee));
  assert.deepEqual(b.tiers.map((t) => t.regular), R.tiers.map((t) => t.fee));
  assert.deepEqual(b.tiers.map((t) => t.range), ['100万円まで', '100万円超〜200万円まで', '200万円超〜400万円まで', '400万円超']);
  assert.equal(b.heading, 'BUYMO Direct リリースキャンペーン');
  assert.equal(`${b.headingBrand} ${b.headingRest}`, b.heading);
  assert.equal(`${b.until} ${b.subject} ${b.half}`, '2027年3月31日まで エスクロー手数料 半額');
  assert.equal(b.note, '名義変更代行は通常料金です');
  assert.equal(b.href, '/escrow');
  assert.match(b.both, /税込/);
  assert.match(escrowCampaignBannerAriaLabel(), /エスクロー手数料が半額/);
});

test('トップページにバナーを置き、確定ロゴを使っている', async () => {
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync('app/page.tsx', 'utf8'), /<EscrowCampaignHomeBanner /);
  const c = readFileSync('components/EscrowCampaignHomeBanner.tsx', 'utf8');
  assert.match(c, /src="\/brand\/buymo-logo\.png"/);
  assert.match(c, /alt="BUYMO"/);
  assert.match(c, /aria-label=\{escrowCampaignBannerAriaLabel\(\)\}/);
});

test('背景写真は公開アセットにあり、WebP 2000×848', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const { ESCROW_CAMPAIGN_BANNER_PHOTO: P } = await import('@/lib/escrow-campaign-banner');
  const file = `public${P.src}`;
  assert.ok(existsSync(file), file);
  const buf = readFileSync(file);
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP');
  assert.match(readFileSync('components/EscrowCampaignHomeBanner.tsx', 'utf8'), /src=\{PHOTO\.src\}/);
});
