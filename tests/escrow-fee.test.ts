// エスクロー手数料（2026-12-18 決定）：買い手のみ負担・売買代金の1％・上限30,000円・最低なし・
// エスクローを選んだときだけ。税込・1円未満切り捨て。売り手0円。問い合わせ課金とは別。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buyerEscrowFee, sellerEscrowFee, escrowFeeRuleLabel, escrowFeeCapReachedAt, ESCROW_FEE_RULE_DEFAULTS,
} from '../lib/escrow-fee';
import { escrowFee, computeQuote, sellerSideEscrowFee } from '../lib/fees';
import { PRICING_DEFAULTS, mergePricingConfig, escrowFeeRuleOf } from '../lib/pricing-config';
import { mergeSettings } from '../lib/ops-core/config';

const R = ESCROW_FEE_RULE_DEFAULTS;

test('初期値は 1％・上限30,000円・買い手負担', () => {
  assert.equal(R.rate, 0.01);
  assert.equal(R.cap, 30_000);
  assert.equal(R.payer, 'buyer');
  assert.equal(PRICING_DEFAULTS.escrowFeeRate, 0.01);
  assert.equal(PRICING_DEFAULTS.escrowFeeCap, 30_000);
  assert.equal(PRICING_DEFAULTS.escrowFeePayer, 'buyer');
  assert.equal(escrowFeeRuleLabel(), '売買代金の1％（上限30,000円）');
});

test('エスクロー未選択は0円', () => {
  assert.equal(buyerEscrowFee(1_000_000, R, false), 0);
  assert.equal(escrowFee(1_000_000, PRICING_DEFAULTS, false), 0);
  const q = computeQuote({ price: 1_000_000, useEscrow: false, downPayment: 0, optionsTotal: 0, useLoan: false, aprPercent: 3.9, months: 60 });
  assert.equal(q.escrow, 0);
  assert.equal(q.grandTotal, 1_000_000);
});

test('売り手は0円', () => {
  assert.equal(sellerEscrowFee(), 0);
  assert.equal(sellerSideEscrowFee(), 0);
});

test('境界値：50万→5,000／100万→10,000／300万ちょうど→30,000／300万超→30,000で頭打ち', () => {
  assert.equal(buyerEscrowFee(500_000), 5_000);
  assert.equal(buyerEscrowFee(1_000_000), 10_000);
  assert.equal(buyerEscrowFee(2_999_999), 29_999);
  assert.equal(buyerEscrowFee(3_000_000), 30_000);
  assert.equal(buyerEscrowFee(3_000_001), 30_000);
  assert.equal(buyerEscrowFee(5_000_000), 30_000);
  assert.equal(buyerEscrowFee(100_000_000), 30_000);
  assert.equal(escrowFeeCapReachedAt(), 3_000_000);
});

test('端数：1円未満切り捨て・最低手数料なし', () => {
  assert.equal(buyerEscrowFee(123_456), 1_234); // 1,234.56 → 1,234
  assert.equal(buyerEscrowFee(999), 9);         // 9.99 → 9
  assert.equal(buyerEscrowFee(99), 0);          // 0.99 → 0（最低額なし）
  assert.equal(buyerEscrowFee(1), 0);
  assert.equal(buyerEscrowFee(0), 0);
  assert.equal(buyerEscrowFee(-500_000), 0);
  assert.equal(buyerEscrowFee(Number.NaN), 0);
  // 料率の浮動小数誤差で1円ずれない（1.1% × 1,000,000 = 11,000 ちょうど）
  assert.equal(buyerEscrowFee(1_000_000, { rate: 0.011, cap: 1_000_000, payer: 'buyer' }), 11_000);
  assert.equal(buyerEscrowFee(1_000_000, { rate: 0.0115, cap: 1_000_000, payer: 'buyer' }), 11_500);
});

test('見積り：エスクロー手数料は売買代金とは別に加算される（買い手）', () => {
  const q = computeQuote({ price: 500_000, useEscrow: true, downPayment: 0, optionsTotal: 49_800, useLoan: false, aprPercent: 3.9, months: 60 });
  assert.equal(q.price, 500_000);
  assert.equal(q.escrow, 5_000);
  assert.equal(q.grandTotal, 500_000 + 5_000 + 49_800);
});

test('表示・契約・明細・管理画面が同じ計算（設定 → 規定 → 金額）', () => {
  const cfg = mergePricingConfig({ escrowFeeRate: 0.02, escrowFeeCap: 50_000 });
  const rule = escrowFeeRuleOf(cfg);
  assert.equal(escrowFee(1_000_000, cfg), buyerEscrowFee(1_000_000, rule));
  assert.equal(escrowFee(1_000_000, cfg), 20_000);
  assert.equal(escrowFee(9_000_000, cfg), 50_000);
  assert.equal(escrowFeeRuleLabel(rule), '売買代金の2％（上限50,000円）');
});

test('保存データに旧方式（価格帯定額 escrowTiers）が残っていても使わない', () => {
  const legacy = {
    escrowTiers: [{ max: 1_000_000, fee: 19_800 }, { max: null, fee: 79_800 }],
    loanRate: 0.04,
  } as unknown as Parameters<typeof mergePricingConfig>[0];
  const cfg = mergePricingConfig(legacy);
  assert.equal('escrowTiers' in cfg, false);
  assert.equal(cfg.escrowFeeRate, 0.01);
  assert.equal(cfg.escrowFeeCap, 30_000);
  assert.equal(escrowFee(500_000, cfg), 5_000);
  assert.equal(escrowFee(5_000_000, cfg), 30_000);
  // 負担者は保存データに何があっても買い手
  const odd = mergePricingConfig({ escrowFeePayer: 'seller' } as unknown as Parameters<typeof mergePricingConfig>[0]);
  assert.equal(odd.escrowFeePayer, 'buyer');
  // 不正な料率（100%超・負）は既定値
  assert.equal(mergePricingConfig({ escrowFeeRate: 1.5 }).escrowFeeRate, 0.01);
  assert.equal(mergePricingConfig({ escrowFeeRate: -0.01 }).escrowFeeRate, 0.01);
});

test('問い合わせ課金は別計算：エスクロー手数料の設定に影響されない', () => {
  // 問い合わせ課金（ops-core）の単価はエスクロー側の設定・計算と独立して扱う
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

// 公開ページの文言：エスクロー手数料（買い手負担・1％・上限30,000円）だけを表示し、
// 旧表示（折半・価格帯定額）と問い合わせ課金の金額を出さない。
const PUBLIC_FILES = [
  'app/escrow/page.tsx',
  'app/tokushoho/page.tsx',
  'app/terms/page.tsx',
  'app/contact/page.tsx',
  'app/franchise/page.tsx',
  'app/for-shops/page.tsx',
  'app/seminar/page.tsx',
  'app/sell/wizard/page.tsx',
  'app/listings/sell-wizard/page.tsx',
  'lib/deal-method.ts',
  'components/PriceBreakdown.tsx',
  'components/LoanApplyForm.tsx',
  'components/PriceLadder.tsx',
];

test('公開ページに旧方式（折半・価格帯定額）の表示が残っていない', () => {
  for (const f of PUBLIC_FILES) {
    const src = readFileSync(f, 'utf8');
    for (const old of ['19,800', '59,800', '79,800', '19800', '59800', '79800', 'escrowTiers', 'directSaleFeeTiers', '双方に', '売主・買主それぞれ', '売主分の手数料']) {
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
