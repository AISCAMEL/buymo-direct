// エスクロー手数料（2026-12-21 本人決定）：買い手・売り手の双方から同額（税込・価格帯定額）。
//   車両価格100万円まで各19,800円／200万円まで各39,800円／400万円まで各59,800円／それ以上各79,800円。
//   境界ちょうど（100万・200万・400万）は下の帯。エスクローを使わない取引は0円。売り手の分は送金額から控除。
// リリースキャンペーン：2027年3月31日（日本時間）まで各9,900／19,900／29,900／39,900円。2027-04-01 00:00 JST から通常料金。
// 名義変更代行：エスクロー利用時は必須（普通車・遠隔69,800円が標準／近隣で封印不要49,800円／軽39,800円）。
// 車庫証明：お客様取得が基本、代行は任意で18,000円。加盟店の出品の売り手側は現行のまま（0円）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buyerEscrowFee, sellerEscrowFee, sellerNetAfterEscrow, escrowFeeRuleLabel, escrowFeeRegularLabel,
  isEscrowFeeCampaignActive, regularEscrowFeePerParty, campaignEndLabel,
  ESCROW_FEE_RULE_DEFAULTS, ESCROW_FEE_TIERS_DEFAULTS, ESCROW_FEE_CAMPAIGN_DEFAULTS, DEALER_LISTING_SELLER_ESCROW_FEE,
  type EscrowFeeRule,
} from '../lib/escrow-fee';
import { escrowFee, computeQuote, sellerSideEscrowFee, buyerSimulation, loanFee } from '../lib/fees';
import { PRICING_DEFAULTS, mergePricingConfig, escrowFeeRuleOf } from '../lib/pricing-config';
import { titleServiceFee, defaultTitleService, titleOptionOf, isTitleServiceRequired } from '../lib/title-service';
import { monthlyPayment } from '../lib/loan';
import { mergeSettings } from '../lib/ops-core/config';

const R = ESCROW_FEE_RULE_DEFAULTS;
/** キャンペーン中（日本時間 2026-12-21 正午） */
const DURING = new Date('2026-12-21T12:00:00+09:00');
/** キャンペーン最終日の最後の1秒（日本時間 2027-03-31 23:59:59） */
const LAST_SECOND = new Date('2027-03-31T23:59:59+09:00');
/** 通常料金に戻る瞬間（日本時間 2027-04-01 00:00:00） */
const AFTER = new Date('2027-04-01T00:00:00+09:00');
/** キャンペーンを OFF にした規定 */
const OFF: EscrowFeeRule = { tiers: R.tiers, campaign: { ...R.campaign!, enabled: false } };

const BOUNDARIES: Array<[number, number, number]> = [
  // [車両価格, 通常（1者あたり）, キャンペーン（1者あたり）]
  [999_999, 19_800, 9_900],
  [1_000_000, 19_800, 9_900],
  [1_000_001, 39_800, 19_900],
  [1_999_999, 39_800, 19_900],
  [2_000_000, 39_800, 19_900],
  [2_000_001, 59_800, 29_900],
  [3_999_999, 59_800, 29_900],
  [4_000_000, 59_800, 29_900],
  [4_000_001, 79_800, 39_900],
  [100_000_000, 79_800, 39_900],
];

test('通常料金の表：100万まで19,800／200万まで39,800／400万まで59,800／それ以上79,800（各・税込）', () => {
  assert.deepEqual(ESCROW_FEE_TIERS_DEFAULTS, [
    { max: 1_000_000, fee: 19_800 },
    { max: 2_000_000, fee: 39_800 },
    { max: 4_000_000, fee: 59_800 },
    { max: null, fee: 79_800 },
  ]);
  assert.deepEqual(PRICING_DEFAULTS.escrowFeeTiers, ESCROW_FEE_TIERS_DEFAULTS);
  assert.equal(escrowFeeRegularLabel(), '車両価格100万円まで各19,800円／200万円まで各39,800円／400万円まで各59,800円／400万円超各79,800円');
});

test('キャンペーンの初期値：2027-03-31まで・各9,900／19,900／29,900／39,900・境界は通常と同じ', () => {
  const c = ESCROW_FEE_CAMPAIGN_DEFAULTS;
  assert.equal(c.enabled, true);
  assert.equal(c.endDate, '2027-03-31');
  assert.deepEqual(c.tiers.map((t) => t.fee), [9_900, 19_900, 29_900, 39_900]);
  assert.deepEqual(c.tiers.map((t) => t.max), ESCROW_FEE_TIERS_DEFAULTS.map((t) => t.max));
  assert.equal(campaignEndLabel(c), '2027年3月31日');
  assert.deepEqual(PRICING_DEFAULTS.escrowFeeCampaign, c);
});

test('境界値（通常料金：2027-04-01以降）：買い手・売り手とも同額', () => {
  for (const [price, regular] of BOUNDARIES) {
    assert.equal(buyerEscrowFee(price, R, true, AFTER), regular, `買い手 ${price}`);
    assert.equal(sellerEscrowFee(price, R, true, false, AFTER), regular, `売り手 ${price}`);
    assert.equal(regularEscrowFeePerParty(price, R), regular, `通常 ${price}`);
  }
});

test('境界値（キャンペーン中）：買い手・売り手とも同額で半額', () => {
  for (const [price, , campaign] of BOUNDARIES) {
    assert.equal(buyerEscrowFee(price, R, true, DURING), campaign, `買い手 ${price}`);
    assert.equal(sellerEscrowFee(price, R, true, false, DURING), campaign, `売り手 ${price}`);
    assert.equal(escrowFee(price, PRICING_DEFAULTS, true, DURING), campaign, `設定経由 ${price}`);
  }
});

test('期間：日本時間2027-03-31 23:59:59まではキャンペーン、2027-04-01 00:00から通常料金', () => {
  assert.equal(isEscrowFeeCampaignActive(R, DURING), true);
  assert.equal(isEscrowFeeCampaignActive(R, LAST_SECOND), true);
  assert.equal(isEscrowFeeCampaignActive(R, new Date(AFTER.getTime() - 1)), true);
  assert.equal(isEscrowFeeCampaignActive(R, AFTER), false);
  assert.equal(buyerEscrowFee(1_380_000, R, true, LAST_SECOND), 19_900);
  assert.equal(buyerEscrowFee(1_380_000, R, true, AFTER), 39_800);
  // UTC表記でも日本時間で判定（2027-03-31T15:00Z ＝ 2027-04-01 00:00 JST）
  assert.equal(isEscrowFeeCampaignActive(R, new Date('2027-03-31T14:59:59Z')), true);
  assert.equal(isEscrowFeeCampaignActive(R, new Date('2027-03-31T15:00:00Z')), false);
});

test('設定OFFなら期間中でも通常料金（19,800／39,800／59,800／79,800）', () => {
  assert.equal(isEscrowFeeCampaignActive(OFF, DURING), false);
  for (const [price, regular] of BOUNDARIES) {
    assert.equal(buyerEscrowFee(price, OFF, true, DURING), regular);
    assert.equal(sellerEscrowFee(price, OFF, true, false, DURING), regular);
  }
  const cfg = mergePricingConfig({ escrowFeeCampaign: { ...ESCROW_FEE_CAMPAIGN_DEFAULTS, enabled: false } });
  assert.equal(escrowFee(1_380_000, cfg, true, DURING), 39_800);
  assert.equal(escrowFeeRuleLabel(escrowFeeRuleOf(cfg), DURING), escrowFeeRegularLabel());
  // 終了日を変えれば延長・短縮できる
  const ext = mergePricingConfig({ escrowFeeCampaign: { ...ESCROW_FEE_CAMPAIGN_DEFAULTS, endDate: '2027-06-30' } });
  assert.equal(escrowFee(1_380_000, ext, true, AFTER), 19_900);
});

test('エスクローを使わない取引は0円（買い手・売り手・キャンペーン中も）', () => {
  for (const now of [DURING, AFTER]) {
    assert.equal(buyerEscrowFee(1_000_000, R, false, now), 0);
    assert.equal(sellerEscrowFee(1_000_000, R, false, false, now), 0);
    assert.equal(escrowFee(1_000_000, PRICING_DEFAULTS, false, now), 0);
    assert.equal(sellerSideEscrowFee(1_000_000, PRICING_DEFAULTS, false, false, now), 0);
  }
  const q = computeQuote({ price: 1_000_000, useEscrow: false, downPayment: 0, optionsTotal: 0, useLoan: false, aprPercent: 3.9, months: 60 });
  assert.equal(q.escrow, 0);
  assert.equal(q.grandTotal, 1_000_000);
  assert.equal(buyerEscrowFee(0, R, true, AFTER), 0);
  assert.equal(buyerEscrowFee(-1, R, true, AFTER), 0);
  assert.equal(buyerEscrowFee(Number.NaN, R, true, AFTER), 0);
});

test('売り手の手取り＝車両価格−売り手のエスクロー手数料（送金額から控除）', () => {
  assert.equal(sellerNetAfterEscrow(1_380_000, R, true, false, AFTER), 1_380_000 - 39_800);
  assert.equal(sellerNetAfterEscrow(1_380_000, R, true, false, DURING), 1_360_100);
  assert.equal(sellerNetAfterEscrow(1_380_000, R, false, false, DURING), 1_380_000);
  assert.equal(sellerNetAfterEscrow(4_000_001, R, true, false, AFTER), 4_000_001 - 79_800);
});

test('加盟店の出品の売り手側は現行のまま（0円・キャンペーンの対象外）、買い手側は同じ表', () => {
  assert.equal(DEALER_LISTING_SELLER_ESCROW_FEE, 0);
  for (const now of [DURING, AFTER]) {
    assert.equal(sellerEscrowFee(1_380_000, R, true, true, now), 0);
    assert.equal(sellerSideEscrowFee(1_380_000, PRICING_DEFAULTS, true, true, now), 0);
  }
  // 加盟店の車の買い手：個人の出品と同じ表（キャンペーンも適用）
  const d = buyerSimulation({ price: 1_380_000, useEscrow: true, isKei: false, garageProof: false, isDealerListing: true, now: DURING });
  assert.equal(d.buyerEscrow, 19_900);
  assert.equal(d.sellerEscrow, 0);
  assert.equal(d.sellerNet, 1_380_000);
  const d2 = buyerSimulation({ price: 1_380_000, useEscrow: true, isKei: false, garageProof: false, isDealerListing: true, now: AFTER });
  assert.equal(d2.buyerEscrow, 39_800);
});

test('名義変更代行：エスクローONは必須で外せない（titleOptIn=false でも付く）', () => {
  assert.equal(isTitleServiceRequired(true), true);
  assert.equal(isTitleServiceRequired(false), false);
  const s = buyerSimulation({ price: 1_380_000, useEscrow: true, isKei: false, titleOptIn: false, garageProof: false, now: DURING });
  assert.equal(s.titleRequired, true);
  assert.equal(s.titleIncluded, true);
  assert.equal(s.titleFee, 69_800);
  assert.equal(s.titleService, 'remote');
});

test('名義変更代行：エスクローOFFは任意（付ける／付けないを選べる）', () => {
  const off = buyerSimulation({ price: 1_380_000, useEscrow: false, isKei: false, titleOptIn: false, garageProof: false });
  assert.equal(off.titleRequired, false);
  assert.equal(off.titleIncluded, false);
  assert.equal(off.titleFee, 0);
  assert.equal(off.quote.grandTotal, 1_380_000);
  const on = buyerSimulation({ price: 1_380_000, useEscrow: false, isKei: false, titleOptIn: true, garageProof: false });
  assert.equal(on.titleFee, 69_800);
  assert.equal(on.quote.escrow, 0);
  assert.equal(on.quote.grandTotal, 1_380_000 + 69_800);
});

test('名義変更代行の区分：普通車・遠隔69,800（標準）／近隣で封印不要49,800／軽39,800', () => {
  assert.equal(titleServiceFee('remote'), 69_800);
  assert.equal(titleServiceFee('standard'), 49_800);
  assert.equal(titleServiceFee('kei'), 39_800);
  assert.equal(defaultTitleService(false, 'far'), 'remote');
  assert.equal(defaultTitleService(false, 'unknown'), 'remote');
  assert.equal(defaultTitleService(false, 'near'), 'standard');
  assert.equal(defaultTitleService(true, 'far'), 'kei');
  assert.equal(titleOptionOf('remote'), 'remote');
  assert.equal(titleOptionOf('standard'), 'standard');
  assert.equal(titleOptionOf('kei'), 'standard');
  const kei = buyerSimulation({ price: 900_000, useEscrow: true, isKei: true, titleService: 'remote', garageProof: false, now: AFTER });
  assert.equal(kei.titleService, 'kei');
  assert.equal(kei.titleFee, 39_800);
  assert.equal(kei.quote.grandTotal, 900_000 + 19_800 + 39_800);
  const near = buyerSimulation({ price: 1_380_000, useEscrow: true, isKei: false, titleService: 'standard', garageProof: false, now: AFTER });
  assert.equal(near.titleFee, 49_800);
  assert.equal(near.quote.grandTotal, 1_380_000 + 39_800 + 49_800);
});

test('名義変更代行・車庫証明代行はキャンペーンでも通常料金', () => {
  const a = buyerSimulation({ price: 1_380_000, useEscrow: true, isKei: false, garageProof: true, now: DURING });
  const b = buyerSimulation({ price: 1_380_000, useEscrow: true, isKei: false, garageProof: true, now: AFTER });
  assert.equal(a.titleFee, b.titleFee);
  assert.equal(a.garageFee, b.garageFee);
  assert.equal(a.garageFee, 18_000);
});

test('車庫証明代行は任意：追加すると合計が+18,000円', () => {
  const base = { price: 1_380_000, useEscrow: true, isKei: false, now: DURING } as const;
  const without = buyerSimulation({ ...base, garageProof: false });
  const withG = buyerSimulation({ ...base, garageProof: true });
  assert.equal(without.garageFee, 0);
  assert.equal(withG.garageFee, 18_000);
  assert.equal(withG.quote.grandTotal - without.quote.grandTotal, 18_000);
});

test('アクア138万円・普通車遠隔・キャンペーン中：買い手19,900＋名義69,800、売り手19,900、手取り1,360,100', () => {
  const s = buyerSimulation({ price: 1_380_000, useEscrow: true, isKei: false, garageProof: false, now: DURING });
  assert.equal(s.campaignActive, true);
  assert.equal(s.buyerEscrow, 19_900);
  assert.equal(s.regularBuyerEscrow, 39_800);
  assert.equal(s.sellerEscrow, 19_900);
  assert.equal(s.regularSellerEscrow, 39_800);
  assert.equal(s.sellerNet, 1_360_100);
  assert.equal(s.titleFee, 69_800);
  // 現金：車両＋エスクロー（買い手）＋名義変更（必須）
  assert.equal(s.quote.grandTotal, 1_380_000 + 19_900 + 69_800); // 1,469,700
  assert.equal(s.quote.grandTotal, 1_469_700);
  const g = buyerSimulation({ price: 1_380_000, useEscrow: true, isKei: false, garageProof: true, now: DURING });
  assert.equal(g.quote.grandTotal, 1_487_700);
});

test('アクア138万円・普通車遠隔・通常料金（2027-04-01以降）：各39,800、手取り1,340,200', () => {
  const s = buyerSimulation({ price: 1_380_000, useEscrow: true, isKei: false, garageProof: false, now: AFTER });
  assert.equal(s.campaignActive, false);
  assert.equal(s.buyerEscrow, 39_800);
  assert.equal(s.sellerEscrow, 39_800);
  assert.equal(s.sellerNet, 1_340_200);
  assert.equal(s.quote.grandTotal, 1_380_000 + 39_800 + 69_800); // 1,489,600
  const g = buyerSimulation({ price: 1_380_000, useEscrow: true, isKei: false, garageProof: true, now: AFTER });
  assert.equal(g.quote.grandTotal, 1_507_600);
});

test('ローン：借入元金＝現金合計−頭金、総額＝現金合計＋ローン手数料、月々は借入額から計算', () => {
  for (const now of [DURING, AFTER]) {
    const cash = buyerSimulation({ price: 1_380_000, useEscrow: true, isKei: false, garageProof: false, now });
    const loan = buyerSimulation({ price: 1_380_000, useEscrow: true, isKei: false, garageProof: false, useLoan: true, downPayment: 0, aprPercent: 6.8, months: 60, now });
    const q = loan.quote;
    assert.equal(q.principalBeforeLoanFee, cash.quote.grandTotal);
    assert.equal(q.loanFee, loanFee(cash.quote.grandTotal));
    assert.equal(q.financed, q.principalBeforeLoanFee + q.loanFee);
    assert.equal(q.grandTotal, cash.quote.grandTotal + q.loanFee);
    assert.equal(q.monthly, monthlyPayment(q.financed, 6.8, 60));
    const dp = buyerSimulation({ price: 1_380_000, useEscrow: true, isKei: false, garageProof: true, useLoan: true, downPayment: 200_000, aprPercent: 6.8, months: 60, now });
    assert.equal(dp.quote.principalBeforeLoanFee, 1_380_000 + dp.buyerEscrow + 69_800 + 18_000 - 200_000);
  }
  // キャンペーン中の具体値（アクア138万円・頭金0・60回・年6.8%）
  const c = buyerSimulation({ price: 1_380_000, useEscrow: true, isKei: false, garageProof: false, useLoan: true, downPayment: 0, aprPercent: 6.8, months: 60, now: DURING }).quote;
  assert.equal(c.principalBeforeLoanFee, 1_469_700);
  assert.equal(c.loanFee, Math.round(1_469_700 * 0.036)); // 52,909
  assert.equal(c.financed, 1_469_700 + 52_909);
});

test('保存データ：旧方式のキー（escrowTiers・料率/上限）が残っていても使わない', () => {
  const legacy = {
    escrowTiers: [{ max: 1_000_000, fee: 5_500 }, { max: null, fee: 11_000 }],
    escrowFeeRate: 0.01, escrowFeeCap: 30_000, escrowFeePayer: 'buyer',
    loanRate: 0.04,
  } as unknown as Parameters<typeof mergePricingConfig>[0];
  const cfg = mergePricingConfig(legacy);
  for (const k of ['escrowTiers', 'escrowFeeRate', 'escrowFeeCap', 'escrowFeePayer']) assert.equal(k in cfg, false, k);
  assert.deepEqual(cfg.escrowFeeTiers, ESCROW_FEE_TIERS_DEFAULTS);
  assert.equal(escrowFee(500_000, cfg, true, AFTER), 19_800);
  assert.equal(escrowFee(5_000_000, cfg, true, AFTER), 79_800);
  assert.equal(escrowFee(5_000_000, cfg, true, DURING), 39_900);
  assert.equal(cfg.loanRate, 0.04);
});

test('保存データ：不正な価格帯・キャンペーンは既定値／境界が合わないキャンペーンは使わない', () => {
  assert.deepEqual(mergePricingConfig({ escrowFeeTiers: [{ max: 100, fee: -1 }] as never }).escrowFeeTiers, ESCROW_FEE_TIERS_DEFAULTS);
  const bad = mergePricingConfig({ escrowFeeCampaign: { enabled: true, endDate: '2027-13-40', name: 'x', tiers: [] } as never });
  assert.deepEqual(bad.escrowFeeCampaign, ESCROW_FEE_CAMPAIGN_DEFAULTS);
  const tiers = [{ max: 1_500_000, fee: 20_000 }, { max: null, fee: 50_000 }];
  const custom = mergePricingConfig({ escrowFeeTiers: tiers });
  assert.equal(custom.escrowFeeCampaign.enabled, false, '境界の違う既定キャンペーンは自動でOFF');
  assert.equal(escrowFee(1_500_000, custom, true, DURING), 20_000);
  assert.equal(escrowFee(1_500_001, custom, true, DURING), 50_000);
});

test('表示・契約・明細・管理画面が同じ計算（設定 → 規定 → 金額 → 文言）', () => {
  const rule = escrowFeeRuleOf(PRICING_DEFAULTS);
  for (const [price] of BOUNDARIES) {
    for (const now of [DURING, AFTER]) {
      assert.equal(escrowFee(price, PRICING_DEFAULTS, true, now), buyerEscrowFee(price, rule, true, now));
      assert.equal(sellerSideEscrowFee(price, PRICING_DEFAULTS, false, true, now), sellerEscrowFee(price, rule, true, false, now));
    }
  }
  assert.equal(
    escrowFeeRuleLabel(rule, DURING),
    '【BUYMO Direct リリースキャンペーン・2027年3月31日まで】車両価格100万円まで各9,900円（通常19,800円）／200万円まで各19,900円（通常39,800円）／400万円まで各29,900円（通常59,800円）／400万円超各39,900円（通常79,800円）',
  );
  assert.equal(escrowFeeRuleLabel(rule, AFTER), escrowFeeRegularLabel(rule));
});

test('問い合わせ課金は別計算：エスクロー手数料の設定に影響されない', () => {
  const s = mergeSettings({ inquiry_unit_price: 1234 });
  assert.equal(s.inquiry_unit_price, 1234);
  const svc = readFileSync('lib/ops-core/service.ts', 'utf8');
  const cfgSrc = readFileSync('lib/ops-core/config.ts', 'utf8');
  for (const src of [svc, cfgSrc]) {
    assert.ok(!src.includes('escrow-fee'), 'ops-core はエスクロー手数料の計算を使わない');
    assert.ok(!/escrowFee/.test(src), 'ops-core はエスクロー手数料の設定を使わない');
  }
  const fee = readFileSync('lib/escrow-fee.ts', 'utf8');
  assert.ok(!/from\s+['"][^'"]*(ops-core|inquir)/.test(fee), 'エスクロー手数料の計算は問い合わせ課金を参照しない');
});

// 公開ページ・購入手続き・管理・メール・ドキュメント：旧方式（買い手のみ・1％・上限30,000円・売り手0円）の表示が残っていない
const PUBLIC_FILES = [
  'app/page.tsx',
  'app/escrow/page.tsx',
  'app/escrow/[id]/page.tsx',
  'app/transfer/page.tsx',
  'app/tokushoho/page.tsx',
  'app/terms/page.tsx',
  'app/cancellation/page.tsx',
  'app/questions/page.tsx',
  'app/contact/page.tsx',
  'app/franchise/page.tsx',
  'app/for-shops/page.tsx',
  'app/seminar/page.tsx',
  'app/sell/wizard/page.tsx',
  'app/listings/sell-wizard/page.tsx',
  'app/dashboard/appraisal/page.tsx',
  'app/llms.txt/route.ts',
  'app/admin/settings/page.tsx',
  'app/admin/escrow/page.tsx',
  'lib/deal-method.ts',
  'lib/faq.ts',
  'lib/email.ts',
  'lib/seller-journey/config.ts',
  'components/PriceBreakdown.tsx',
  'components/LoanApplyForm.tsx',
  'components/PriceLadder.tsx',
  'components/EscrowConsentGate.tsx',
  'components/EscrowOptionsPicker.tsx',
  'components/PurchaseRoles.tsx',
  'components/EscrowCampaignBanner.tsx',
  'README.md',
  'docs/SPEC.md',
  'docs/API.md',
  'docs/seller-journey.md',
  'supabase/schema.sql',
];
const OLD_WORDING = [
  '1%', '1％', '0.01', '30,000円', '上限30,000', '上限¥30,000', '上限3万円', '買い手のみ', '売り手負担なし', '売り手0円', '売主0円',
  '売り手の手数料0円', '売り手のエスクロー手数料は0円', 'escrowFeeRate', 'escrowFeeCap', 'escrowFeePayer', 'escrowTiers',
  'まるごとおまかせ', 'すべて代行',
];

test('旧表示（買い手のみ・1％・上限30,000円・売り手0円）が公開ページ・管理・メール・ドキュメントに残っていない', () => {
  for (const f of PUBLIC_FILES) {
    const src = readFileSync(f, 'utf8');
    for (const old of OLD_WORDING) {
      assert.ok(!src.includes(old), `${f} に旧表示「${old}」が残っている`);
    }
  }
});

test('公開ページに問い合わせ課金の金額を出さない（ops-core の単価を読まない）', () => {
  for (const f of PUBLIC_FILES) {
    const src = readFileSync(f, 'utf8');
    assert.ok(!src.includes('inquiry_unit_price'), `${f} が問い合わせ課金の単価を参照している`);
    assert.ok(!src.includes('ops-core'), `${f} が問い合わせ課金（ops-core）を参照している`);
    assert.ok(!/問い合わせ課金[^。]*?[0-9０-９][0-9０-９,，]*\s*円/.test(src), `${f} に問い合わせ課金の金額がある`);
  }
});

test('購入手続き・名義変更・特商法・FAQ・エスクローページに役割分担（お客様がすること／BUYMOがすること）がある', () => {
  for (const f of ['app/escrow/page.tsx', 'app/escrow/[id]/page.tsx', 'app/transfer/page.tsx', 'components/PriceBreakdown.tsx']) {
    assert.ok(readFileSync(f, 'utf8').includes('PurchaseRoles'), `${f} に役割分担の表示がない`);
  }
  const roles = readFileSync('lib/purchase-roles.ts', 'utf8');
  assert.ok(roles.includes('車庫証明'));
  assert.ok(readFileSync('app/tokushoho/page.tsx', 'utf8').includes('役務の分担'));
  assert.ok(readFileSync('app/questions/page.tsx', 'utf8').includes('全部の手続きをしてくれますか'));
});

test('取引作成（申込・オファー合意）は売り手手数料を共通の計算で記録し、名義変更代行を必須で付ける', () => {
  // 取引を作る処理は1か所だけ。申込もオファーもそこを通る
  const svc = readFileSync('lib/escrow-service.ts', 'utf8');
  assert.ok(svc.includes('seller_fee: sellerSideEscrowFee('));
  assert.ok(svc.includes('title_fee: titleServiceFee('));
  const esc = readFileSync('app/escrow/actions.ts', 'utf8');
  assert.ok(esc.includes("option === 'self'"), 'エスクロー取引で名義変更「自分で行う」を選べない');
  const offers = readFileSync('app/dashboard/offers/actions.ts', 'utf8');
  for (const src of [esc, offers]) {
    assert.ok(src.includes('startEscrow('));
    assert.ok(!/from\('escrow_transactions'\)\s*\.insert/.test(src), '取引を別の場所で作らない');
  }
});

test('マイグレーション 20240812 の保存値はコードの既定値と同じ・追加のみ（削除・上書きなし）', () => {
  const sql = readFileSync('supabase/migrations/20240812_escrow_fee_both_tiers_campaign.sql', 'utf8');
  const lits = [...sql.matchAll(/'(\[\{.*?\}\]|\{"enabled".*?\})'::jsonb/g)].map((m) => JSON.parse(m[1]));
  assert.equal(lits.length, 2);
  const cfg = mergePricingConfig({ escrowFeeTiers: lits[0], escrowFeeCampaign: lits[1] });
  assert.deepEqual(cfg.escrowFeeTiers, ESCROW_FEE_TIERS_DEFAULTS);
  assert.deepEqual(cfg.escrowFeeCampaign, ESCROW_FEE_CAMPAIGN_DEFAULTS);
  const body = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').toLowerCase();
  for (const bad of ['delete ', 'drop ', 'truncate', " - 'escrowtiers'", 'alter table public.escrow_transactions']) {
    assert.ok(!body.includes(bad), `破壊的な操作「${bad}」がある`);
  }
  assert.ok(body.includes('coalesce(s.value -> \'escrowfeetiers\''), '既に保存された値は上書きしない');
  // 取りやめた 20240811 は何もしない
  const old = readFileSync('supabase/migrations/20240811_escrow_fee_buyer_rate.sql', 'utf8');
  assert.equal(old.split('\n').filter((l) => l.trim() && !l.trim().startsWith('--')).join('\n').trim(), 'select 1;');
});
