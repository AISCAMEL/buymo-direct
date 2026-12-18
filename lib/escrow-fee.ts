// エスクロー手数料の計算（表示・契約・明細・管理画面で共通に使う唯一の計算）。
//
// 決定内容（2026-12-18）
// - 負担者は買い手のみ。売り手のエスクロー手数料は 0 円（個人・加盟店の出品とも）。
// - 金額は売買代金（車両代金）× 料率。上限額で頭打ち。最低手数料は設けない。
// - エスクローを希望・選択した取引にだけかかる。選択しない取引は 0 円。
// - 料率・上限額は税込の金額として扱う（他の表示料金と同じく「税込」で表示）。
// - 端数処理：1円未満切り捨て。
// - 加盟店・掲載店の問い合わせ課金（ops-core の台帳）とは別の料金で、ここでは扱わない。
//
// 取引ごとの金額は、エスクロー取引を作った時点で escrow_transactions.escrow_fee（買い手）／
// seller_fee（売り手＝0）に記録し、あとから計算し直さない（合意・契約済みの取引は遡って変えない）。
// クライアント/サーバー両方から import できるよう、副作用なしのプレーンな定義のみ。

export type EscrowFeePayer = 'buyer';

export interface EscrowFeeRule {
  /** 料率（0〜1。例 0.01 = 1%） */
  rate: number;
  /** 上限額（円・税込） */
  cap: number;
  /** 負担者（買い手のみ） */
  payer: EscrowFeePayer;
}

export const ESCROW_FEE_RULE_DEFAULTS: EscrowFeeRule = { rate: 0.01, cap: 30_000, payer: 'buyer' };

/** 端数処理の表示名（規約・明細の注記に使う） */
export const ESCROW_FEE_ROUNDING_LABEL = '1円未満切り捨て';

/**
 * 買い手のエスクロー手数料（円・税込）。
 * - useEscrow が false（エスクロー未選択）なら 0 円。
 * - floor(売買代金 × 料率)、上限 cap。最低額なし。
 * 料率は 0.01% 単位（basis point）に丸めてから整数で計算し、浮動小数の誤差で 1 円ずれないようにする。
 */
export function buyerEscrowFee(price: number, rule: EscrowFeeRule = ESCROW_FEE_RULE_DEFAULTS, useEscrow = true): number {
  if (!useEscrow) return 0;
  const p = Math.floor(Number(price));
  if (!Number.isFinite(p) || p <= 0) return 0;
  const bps = Math.round(Math.max(0, rule.rate) * 10_000);
  const raw = Math.floor((p * bps) / 10_000);
  const cap = Math.max(0, Math.floor(rule.cap));
  return Math.min(raw, cap);
}

/** 売り手のエスクロー手数料：常に 0 円（買い手負担のみ）。 */
export function sellerEscrowFee(): number {
  return 0;
}

/** 料率の表示（例 0.01 → "1"、0.015 → "1.5"） */
export function escrowFeeRatePercent(rule: EscrowFeeRule = ESCROW_FEE_RULE_DEFAULTS): string {
  const pct = Math.round(rule.rate * 10_000) / 100;
  return String(pct);
}

/** 規定の短い説明（例「売買代金の1％（上限30,000円）」）。 */
export function escrowFeeRuleLabel(rule: EscrowFeeRule = ESCROW_FEE_RULE_DEFAULTS): string {
  return `売買代金の${escrowFeeRatePercent(rule)}％（上限${Math.floor(rule.cap).toLocaleString('ja-JP')}円）`;
}

/** 公開ページ・規約・契約で使う説明文（負担者・適用条件・税・端数を含む）。 */
export function escrowFeeRuleSentence(rule: EscrowFeeRule = ESCROW_FEE_RULE_DEFAULTS): string {
  return `エスクロー手数料は、エスクロー決済をご希望・ご選択いただいた取引にのみかかり、買い手のご負担で${escrowFeeRuleLabel(rule)}・税込です（${ESCROW_FEE_ROUNDING_LABEL}、最低手数料なし）。売り手の負担は0円です。エスクローを利用しない取引は0円です。`;
}

/** 手数料が上限に達する売買代金（これ以上は上限で頭打ち）。料率0なら 0。 */
export function escrowFeeCapReachedAt(rule: EscrowFeeRule = ESCROW_FEE_RULE_DEFAULTS): number {
  const bps = Math.round(Math.max(0, rule.rate) * 10_000);
  if (bps <= 0) return 0;
  return Math.ceil((Math.max(0, Math.floor(rule.cap)) * 10_000) / bps);
}

/** 例示用（表示の例と境界値テストで同じ値を使う） */
export const ESCROW_FEE_EXAMPLES: number[] = [500_000, 1_000_000, 3_000_000];
