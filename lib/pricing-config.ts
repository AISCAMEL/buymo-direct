// 料金・係数の設定（本部で編集可能）。デフォルト値はここに集約。
// クライアント/サーバー両方から import できるよう、副作用なしのプレーンな定義のみ。
import { ESCROW_FEE_TIERS_DEFAULTS, ESCROW_FEE_CAMPAIGN_DEFAULTS, normalizeEscrowFeeTiers, normalizeEscrowFeeCampaign, type EscrowFeeCampaign, type EscrowFeeRule, type EscrowFeeTier } from '@/lib/escrow-fee';

export interface PricingConfig {
  // エスクロー手数料（2026-12-21 決定）：買い手・売り手の双方から同額（税込・定額）。車両価格が max「以下」なら fee。
  // 計算は lib/escrow-fee.ts に一本化。保存キーは escrowFeeTiers（旧 escrowTiers は「max 未満」判定だったため読まない）。
  escrowFeeTiers: EscrowFeeTier[];
  // エスクロー手数料のキャンペーン（リリースキャンペーン：半額・2027-03-31 まで）。ON/OFF・終了日（日本時間・この日を含む）・金額。
  // 終了日を過ぎると自動で通常料金（escrowFeeTiers）に戻る。enabled=false にすれば即時に通常料金。
  escrowFeeCampaign: EscrowFeeCampaign;
  // ローン手数料
  loanRate: number;       // 例 0.036
  loanFeeMin: number;     // 下限 例 11000
  // 名義変更代行
  transferNormal: number; // 普通車
  transferKei: number;    // 軽自動車
  // 車庫証明取得代行（任意オプション）
  garageProofFee: number;
  // 市場相場の参考額（おトク比較表示用。P2P大手の公表料金ベース・当社調べ）
  marketNameChange: number;  // 名義変更の市場相場参考
  marketGarageProof: number; // 車庫証明の市場相場参考
  // 保証（計算式）
  warrantyBaseKei: number;
  warrantyBaseDomestic: number;
  warrantyBaseImport: number;
  warrantyAgeFreeYears: number;  // 何年落ちまで係数1.0
  warrantyAgeStep: number;       // 1年ごとの加算（例 0.08 = +8%）
  warrantyMileageFreeKm: number; // 何kmまで係数1.0
  warrantyMileageStep: number;   // 1万kmごとの加算（例 0.05 = +5%）
  warrantyCap: number;           // 上限
  // 保証の全体調整（％）。PDF料金表の税込価格に対して加算/割引。正=上乗せ, 負=割引。0=そのまま。
  warrantyAdjustPercent: number;
  // マッチング手数料（加盟店→本部の成果報酬）。料率はサービスカテゴリー単位。
  matchingFeeRateByCategory: Record<string, number>; // 例 {'整備・修理':0.10}
  matchingFeeDefaultRate: number;                     // 個別未設定時の既定料率（例 0.10）
  matchingFeeMinFee: number;                          // 最低手数料（税抜, 例 1100）
  matchingFeeTaxRate: number;                         // 消費税率（例 0.10）
  // 消費税マスター（見積・請求で使用。将来変更可能）
  consumptionTaxRate: number;                         // 標準税率（例 0.10）
  // 手数料の締め請求
  billingClosingDay: number;                          // 締め日（0=末日, 1〜28=その日）
  billingDueDays: number;                             // 締め後の支払期限（日数, 例 14）
  // 有料会員（加盟店の月額のうち会費部分）
  membershipMonthlyFee: number;                       // 有料会員 月額＝会費（税別, 例 33000）
  // 買取加盟（フランチャイズ）。加盟店の月額＝会費（membershipMonthlyFee）＋システム利用料（franchiseSystemFee）。
  joiningFee: number;                                 // 加盟金（初回・税別, 例 500000＝税込 550000）
  franchiseTrainingFee: number;                       // 研修費（初回・税別, 例 200000＝税込 220000）
  franchiseSupportFee: number;                        // 開業サポート費（初回・税込, 例 230000）
  franchiseSystemFee: number;                         // システム利用料 月額（税別, 例 22000）。加盟店の月額の内数
  franchiseDeposit: number;                           // 保証金（税込, 例 100000）
  // ※ 加盟店の出品料・成約手数料は別途（金額・率は未指定）。下のオークション出品料・成約手数料率は
  //   オークション代行の決算書・加盟店向け画面で使う運用値（確定条件ではない。決まったら本部が料金設定で変える）。
  // カード決済（Square）の手数料上乗せ率。提示額に加算して請求（例 0.036 = 3.6%）
  squareSurchargeRate: number;
  // オークション
  auctionListingFee: number;                          // オークション出品料（1台, 例 10000）
  dealCommissionRate: number;                          // 成約手数料率＝利益に対して（例 0.03 = 3%）。オークション決算書で算出。
  advanceCommissionRate: number;                       // 本部が立て替えた車の手数料率＝利益に対して（例 0.5 = 50%）
  // 加盟店の車がBUYMOダイレクトで売れたときの成約手数料（売価の価格帯ごと・税別）。運用値（確定条件ではない）。
  directSaleFeeTiers: { max: number | null; fee: number }[];
  // 本部からの案件紹介料（買取額の価格帯ごと・税別）。全国の加盟店ページからの直接相談は対象外。
  hqReferralFeeTiers: { max: number | null; fee: number }[];
}

export const PRICING_DEFAULTS: PricingConfig = {
  escrowFeeTiers: ESCROW_FEE_TIERS_DEFAULTS,
  escrowFeeCampaign: ESCROW_FEE_CAMPAIGN_DEFAULTS,
  loanRate: 0.036,
  loanFeeMin: 11000,
  transferNormal: 49800,
  transferKei: 39800,
  garageProofFee: 18000,
  marketNameChange: 55000,
  marketGarageProof: 20000,
  warrantyBaseKei: 12000,
  warrantyBaseDomestic: 18000,
  warrantyBaseImport: 40000,
  warrantyAgeFreeYears: 3,
  warrantyAgeStep: 0.08,
  warrantyMileageFreeKm: 50000,
  warrantyMileageStep: 0.05,
  warrantyCap: 150000,
  warrantyAdjustPercent: 0,
  // ※ 料率はあくまで初期の目安。本部で調整可能（法務確認のうえ確定してください）。
  matchingFeeRateByCategory: {
    '査定・買取': 0.03,
    '整備・修理': 0.10,
    '美装': 0.10,
    '電装・取付': 0.10,
    '物流・手続き': 0.08,
    'その他': 0.10,
  },
  matchingFeeDefaultRate: 0.10,
  matchingFeeMinFee: 1100,
  matchingFeeTaxRate: 0.10,
  consumptionTaxRate: 0.10,
  billingClosingDay: 0,
  billingDueDays: 14,
  membershipMonthlyFee: 33000,
  joiningFee: 500000,
  franchiseTrainingFee: 200000,
  franchiseSupportFee: 230000,
  franchiseSystemFee: 22000,
  franchiseDeposit: 100000,
  squareSurchargeRate: 0.036,
  auctionListingFee: 10000,
  dealCommissionRate: 0.03,
  advanceCommissionRate: 0.5,
  directSaleFeeTiers: [
    { max: 500_000, fee: 10000 },
    { max: 1_000_000, fee: 20000 },
    { max: 2_000_000, fee: 30000 },
    { max: null, fee: 50000 },
  ],
  hqReferralFeeTiers: [
    { max: 300_000, fee: 10000 },
    { max: 1_000_000, fee: 20000 },
    { max: 2_000_000, fee: 30000 },
    { max: null, fee: 50000 },
  ],
};

/** 保証の税込価格に本部調整（％）を適用。 */
export function applyWarrantyAdjust(taxInclFee: number, adjustPercent?: number): number {
  const pct = typeof adjustPercent === 'number' && Number.isFinite(adjustPercent) ? adjustPercent : 0;
  if (!pct) return taxInclFee;
  return Math.max(0, Math.round(taxInclFee * (1 + pct / 100)));
}

// 期間係数は固定（6/12/24ヶ月）。
export const WARRANTY_PERIOD_FACTOR: Record<number, number> = { 6: 1.0, 12: 1.7, 24: 2.4 };
export const WARRANTY_MONTHS = [6, 12, 24] as const;

/** DB等から来た部分的な設定をデフォルトにマージ（数値のみ・不正値は無視）。 */
export function mergePricingConfig(partial?: Partial<PricingConfig> | null): PricingConfig {
  if (!partial || typeof partial !== 'object') return PRICING_DEFAULTS;
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);
  // 符号あり（割引でマイナス可）。-100〜1000% に制限。
  const signed = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= -100 && v <= 1000 ? v : d);
  const tierList = (v: unknown, d: { max: number | null; fee: number }[]) =>
    Array.isArray(v) && v.length
      ? (v as { max: unknown; fee: unknown }[])
          .filter((t) => t && typeof t.fee === 'number')
          .map((t) => ({ max: t.max === null || typeof t.max === 'number' ? (t.max as number | null) : null, fee: Math.max(0, t.fee as number) }))
      : d;
  // 保存データに旧方式のキー（escrowTiers＝max 未満判定の価格帯、escrowFeeRate/escrowFeeCap/escrowFeePayer＝
  // 2026-12-18〜20 の料率・上限方式）が残っていても読まない（誤計算の防止）。escrowFeeTiers だけを検証して使う。
  const escTiers = normalizeEscrowFeeTiers((partial as { escrowFeeTiers?: unknown }).escrowFeeTiers) ?? PRICING_DEFAULTS.escrowFeeTiers;
  // キャンペーンが保存されていない／不正なら既定（ON・2027-03-31 まで）。通常料金の境界を変えた場合は
  // 境界の合わない既定キャンペーンは使わず OFF にする（誤計算の防止）。
  return {
    escrowFeeTiers: escTiers,
    escrowFeeCampaign:
      normalizeEscrowFeeCampaign((partial as { escrowFeeCampaign?: unknown }).escrowFeeCampaign, escTiers) ??
      (sameBoundaries(escTiers, PRICING_DEFAULTS.escrowFeeCampaign.tiers) ? PRICING_DEFAULTS.escrowFeeCampaign : { ...PRICING_DEFAULTS.escrowFeeCampaign, enabled: false }),
    loanRate: num(partial.loanRate, PRICING_DEFAULTS.loanRate),
    loanFeeMin: num(partial.loanFeeMin, PRICING_DEFAULTS.loanFeeMin),
    transferNormal: num(partial.transferNormal, PRICING_DEFAULTS.transferNormal),
    transferKei: num(partial.transferKei, PRICING_DEFAULTS.transferKei),
    garageProofFee: num(partial.garageProofFee, PRICING_DEFAULTS.garageProofFee),
    marketNameChange: num(partial.marketNameChange, PRICING_DEFAULTS.marketNameChange),
    marketGarageProof: num(partial.marketGarageProof, PRICING_DEFAULTS.marketGarageProof),
    warrantyBaseKei: num(partial.warrantyBaseKei, PRICING_DEFAULTS.warrantyBaseKei),
    warrantyBaseDomestic: num(partial.warrantyBaseDomestic, PRICING_DEFAULTS.warrantyBaseDomestic),
    warrantyBaseImport: num(partial.warrantyBaseImport, PRICING_DEFAULTS.warrantyBaseImport),
    warrantyAgeFreeYears: num(partial.warrantyAgeFreeYears, PRICING_DEFAULTS.warrantyAgeFreeYears),
    warrantyAgeStep: num(partial.warrantyAgeStep, PRICING_DEFAULTS.warrantyAgeStep),
    warrantyMileageFreeKm: num(partial.warrantyMileageFreeKm, PRICING_DEFAULTS.warrantyMileageFreeKm),
    warrantyMileageStep: num(partial.warrantyMileageStep, PRICING_DEFAULTS.warrantyMileageStep),
    warrantyCap: num(partial.warrantyCap, PRICING_DEFAULTS.warrantyCap),
    warrantyAdjustPercent: signed(partial.warrantyAdjustPercent, PRICING_DEFAULTS.warrantyAdjustPercent),
    matchingFeeRateByCategory: mergeRateMap(partial.matchingFeeRateByCategory),
    matchingFeeDefaultRate: rate(partial.matchingFeeDefaultRate, PRICING_DEFAULTS.matchingFeeDefaultRate),
    matchingFeeMinFee: num(partial.matchingFeeMinFee, PRICING_DEFAULTS.matchingFeeMinFee),
    matchingFeeTaxRate: rate(partial.matchingFeeTaxRate, PRICING_DEFAULTS.matchingFeeTaxRate),
    consumptionTaxRate: rate(partial.consumptionTaxRate, PRICING_DEFAULTS.consumptionTaxRate),
    billingClosingDay: num(partial.billingClosingDay, PRICING_DEFAULTS.billingClosingDay),
    billingDueDays: num(partial.billingDueDays, PRICING_DEFAULTS.billingDueDays),
    membershipMonthlyFee: num(partial.membershipMonthlyFee, PRICING_DEFAULTS.membershipMonthlyFee),
    joiningFee: legacyJoiningFee(partial) ? PRICING_DEFAULTS.joiningFee : num(partial.joiningFee, PRICING_DEFAULTS.joiningFee),
    franchiseTrainingFee: num(partial.franchiseTrainingFee, PRICING_DEFAULTS.franchiseTrainingFee),
    franchiseSupportFee: num(partial.franchiseSupportFee, PRICING_DEFAULTS.franchiseSupportFee),
    franchiseSystemFee: num(partial.franchiseSystemFee, PRICING_DEFAULTS.franchiseSystemFee),
    franchiseDeposit: num(partial.franchiseDeposit, PRICING_DEFAULTS.franchiseDeposit),
    squareSurchargeRate: rate(partial.squareSurchargeRate, PRICING_DEFAULTS.squareSurchargeRate),
    auctionListingFee: num(partial.auctionListingFee, PRICING_DEFAULTS.auctionListingFee),
    dealCommissionRate: rate(partial.dealCommissionRate, PRICING_DEFAULTS.dealCommissionRate),
    advanceCommissionRate: rate(partial.advanceCommissionRate, PRICING_DEFAULTS.advanceCommissionRate),
    directSaleFeeTiers: tierList(partial.directSaleFeeTiers, PRICING_DEFAULTS.directSaleFeeTiers),
    hqReferralFeeTiers: tierList(partial.hqReferralFeeTiers, PRICING_DEFAULTS.hqReferralFeeTiers),
  };
}

/** 2026-12-24 より前に保存した加盟金の額（税別 550,000円）。 */
const LEGACY_JOINING_FEE = 550_000;

/**
 * 加盟金の旧い保存値か。2026-12-24 に加盟金を「税込 550,000円＝税別 500,000円」に改めた。
 * 研修費・開業サポート費の項目が無い（＝改定前に保存した）データの 550,000 だけを旧い値とみなし、新しい既定で読む。
 * 改定後に料金設定を保存すると新しい項目が一緒に入るので、それ以降の値はそのまま使う。
 */
function legacyJoiningFee(p: Partial<PricingConfig>): boolean {
  return p.joiningFee === LEGACY_JOINING_FEE && p.franchiseTrainingFee === undefined && p.franchiseSupportFee === undefined;
}

export type FranchiseInitialCosts = {
  /** すべて税込。exclTax がある項目は税別の額も示せる */
  rows: { key: 'joining' | 'training' | 'support' | 'deposit'; label: string; amount: number; exclTax: number | null }[];
  joining: number; training: number; support: number; deposit: number;
  /** 加盟時の合計（税込） */
  total: number;
};

/** 加盟時にかかる費用（税込）の内訳と合計。既定は 55万＋22万＋23万＋10万＝110万円。 */
export function franchiseInitialCosts(cfg: PricingConfig = PRICING_DEFAULTS): FranchiseInitialCosts {
  const yen = (n: number) => Math.max(0, Math.round(n));
  const incl = (n: number) => yen(yen(n) * (1 + cfg.consumptionTaxRate));
  const joining = incl(cfg.joiningFee);
  const training = incl(cfg.franchiseTrainingFee);
  const support = yen(cfg.franchiseSupportFee);
  const deposit = yen(cfg.franchiseDeposit);
  return {
    rows: [
      { key: 'joining', label: '加盟金', amount: joining, exclTax: yen(cfg.joiningFee) },
      { key: 'training', label: '研修費', amount: training, exclTax: yen(cfg.franchiseTrainingFee) },
      { key: 'support', label: '開業サポート費', amount: support, exclTax: null },
      { key: 'deposit', label: '保証金', amount: deposit, exclTax: null },
    ],
    joining, training, support, deposit,
    total: joining + training + support + deposit,
  };
}

/**
 * 加盟店の月額（税別）の内訳。月額＝有料会員の会費＋システム利用料（システム利用料は月額の内数）。
 * 例）33,000円＋22,000円＝55,000円（税別）。会費とシステム利用料を別々に足し直さないこと（二重計上の防止）。
 */
export function franchiseMonthlyBreakdown(cfg: PricingConfig = PRICING_DEFAULTS): { membership: number; system: number; total: number } {
  const membership = Math.max(0, Math.round(cfg.membershipMonthlyFee));
  const system = Math.max(0, Math.round(cfg.franchiseSystemFee));
  return { membership, system, total: membership + system };
}

/** 設定からエスクロー手数料の規定を取り出す（計算は lib/escrow-fee.ts）。 */
export function escrowFeeRuleOf(cfg: PricingConfig = PRICING_DEFAULTS): EscrowFeeRule {
  return {
    tiers: cfg.escrowFeeTiers?.length ? cfg.escrowFeeTiers : ESCROW_FEE_TIERS_DEFAULTS,
    campaign: cfg.escrowFeeCampaign ?? null,
  };
}

/** 価格帯の境界（max の並び）が同じか */
function sameBoundaries(a: EscrowFeeTier[], b: EscrowFeeTier[]): boolean {
  return a.length === b.length && a.every((t, i) => t.max === b[i].max);
}

/** 料率（0〜1）。範囲外・不正は既定値。 */
function rate(v: unknown, d: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 ? v : d;
}

/** カテゴリー別料率マップをデフォルトにマージ（0〜1 の数値のみ採用）。 */
function mergeRateMap(partial: unknown): Record<string, number> {
  const base = { ...PRICING_DEFAULTS.matchingFeeRateByCategory };
  if (partial && typeof partial === 'object') {
    for (const [k, v] of Object.entries(partial as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1) base[k] = v;
    }
  }
  return base;
}

/** 価格帯の表から手数料を引く（max 未満ならその fee。最後は max=null）。 */
export function tierFee(amount: number, tiers: { max: number | null; fee: number }[]): number {
  if (!(amount > 0) || !tiers.length) return 0;
  for (const t of tiers) if (t.max === null || amount < t.max) return t.fee;
  return tiers[tiers.length - 1].fee;
}
