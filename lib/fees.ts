import { monthlyPayment } from '@/lib/loan';
import { PRICING_DEFAULTS, escrowFeeRuleOf, type PricingConfig } from '@/lib/pricing-config';
import { buyerEscrowFee, sellerEscrowFee, regularEscrowFeePerParty, isEscrowFeeCampaignActive } from '@/lib/escrow-fee';
import { isTitleServiceRequired, titleServiceFee, type TitleService } from '@/lib/title-service';

// ── エスクロー手数料（買い手・売り手の双方・価格帯ごとの定額・税込）──────────────
// 計算そのものは lib/escrow-fee.ts。ここは設定（PricingConfig）から規定を取り出して渡すだけ。
/** 買い手のエスクロー手数料。エスクローを選んだ取引（useEscrow=true）にだけかかる。 */
export function escrowFee(price: number, cfg: PricingConfig = PRICING_DEFAULTS, useEscrow = true, now: Date = new Date()): number {
  return buyerEscrowFee(price, escrowFeeRuleOf(cfg), useEscrow, now);
}

/**
 * 売り手のエスクロー手数料（売主への送金額から差し引く）。
 * 個人の出品は買い手と同額。加盟店の出品（isDealerListing）は現行の扱いのまま（lib/escrow-fee.ts の
 * DEALER_LISTING_SELLER_ESCROW_FEE）。加盟店の成約報酬は lib/sale-commission.ts の別計上。
 */
export function sellerSideEscrowFee(price: number, cfg: PricingConfig = PRICING_DEFAULTS, isDealerListing = false, useEscrow = true, now: Date = new Date()): number {
  return sellerEscrowFee(price, escrowFeeRuleOf(cfg), useEscrow, isDealerListing, now);
}

// ── ローン手数料：借入元金 × loanRate（下限 loanFeeMin・上限なし）───────────
export function loanFee(principal: number, cfg: PricingConfig = PRICING_DEFAULTS): number {
  if (principal <= 0) return cfg.loanFeeMin;
  return Math.max(cfg.loanFeeMin, Math.round(principal * cfg.loanRate));
}

// ── 名義変更代行 ───────────────────────────────────────────────────────
export function transferFee(isKei: boolean, cfg: PricingConfig = PRICING_DEFAULTS): number {
  return isKei ? cfg.transferKei : cfg.transferNormal;
}

// 旧APIとの互換（既存 import 用）
export const OPTION_PRICES = {
  transferNormal: PRICING_DEFAULTS.transferNormal,
  transferKei: PRICING_DEFAULTS.transferKei,
  garage: 11000,
};

// ── 売り手手数料（受取額から差引：既存の fee_rate％）────────────────────
export function sellerFee(price: number, feeRatePercent: number): number {
  return Math.round(Math.max(0, price) * Math.max(0, feeRatePercent) / 100);
}

// ── 買い手の見積り一式 ──────────────────────────────────────────────────
export interface QuoteInput {
  price: number;
  /** エスクロー決済を希望・選択するか（false なら手数料 0 円） */
  useEscrow: boolean;
  downPayment: number;
  optionsTotal: number;
  useLoan: boolean;
  aprPercent: number;
  months: number;
  /** 計算の基準時刻（キャンペーン判定。省略時は現在） */
  now?: Date;
}
export interface Quote {
  price: number;
  escrow: number;
  optionsTotal: number;
  principalBeforeLoanFee: number;
  loanFee: number;
  financed: number;
  grandTotal: number;
  monthly: number;
}

export function computeQuote(input: QuoteInput, cfg: PricingConfig = PRICING_DEFAULTS): Quote {
  const price = Math.max(0, input.price);
  const escrow = escrowFee(price, cfg, input.useEscrow, input.now ?? new Date());
  const optionsTotal = Math.max(0, input.optionsTotal);
  const down = Math.max(0, Math.min(input.downPayment, price + escrow + optionsTotal));
  const principalBeforeLoanFee = Math.max(0, price + escrow + optionsTotal - down);
  const lf = input.useLoan ? loanFee(principalBeforeLoanFee, cfg) : 0;
  const financed = principalBeforeLoanFee + lf;
  const grandTotal = price + escrow + optionsTotal + lf;
  const monthly = input.useLoan ? monthlyPayment(financed, input.aprPercent, input.months) : 0;
  return { price, escrow, optionsTotal, principalBeforeLoanFee, loanFee: lf, financed, grandTotal, monthly };
}

// ── 車両詳細・ローン申込のお支払いシミュレーション（買い手・売り手の内訳）────────────
// エスクローON：エスクロー手数料（買い手・売り手）＋名義変更代行（必須・買い手負担）。
// エスクローOFF：エスクロー手数料0円、名義変更代行は任意（titleOptIn）。
// 車庫証明はお客様取得が基本。代行（garageProof）は任意で cfg.garageProofFee を加算。
export interface BuyerSimInput {
  price: number;
  useEscrow: boolean;
  isKei: boolean;
  /** 普通車の区分（軽は無視して kei）。省略時は遠方前提の remote。 */
  titleService?: TitleService;
  /** エスクローOFFのときに名義変更代行を付けるか（ONのときは無視して必ず付ける） */
  titleOptIn?: boolean;
  garageProof: boolean;
  warrantyFee?: number;
  transportFee?: number;
  /** 加盟店の出品か（売り手側のエスクロー手数料の扱いに使う） */
  isDealerListing?: boolean;
  useLoan?: boolean;
  downPayment?: number;
  aprPercent?: number;
  months?: number;
  /** 計算の基準時刻（キャンペーン判定。省略時は現在） */
  now?: Date;
}
export interface BuyerSim {
  quote: Quote;
  buyerEscrow: number;
  sellerEscrow: number;
  /** キャンペーン中か（エスクロー手数料のみ対象） */
  campaignActive: boolean;
  /** 通常料金での買い手・売り手のエスクロー手数料（「通常◯円」表示用。請求には使わない） */
  regularBuyerEscrow: number;
  regularSellerEscrow: number;
  sellerNet: number;
  titleRequired: boolean;
  titleIncluded: boolean;
  titleService: TitleService;
  titleFee: number;
  garageFee: number;
  optionsTotal: number;
}

export function buyerSimulation(input: BuyerSimInput, cfg: PricingConfig = PRICING_DEFAULTS): BuyerSim {
  const price = Math.max(0, input.price);
  const now = input.now ?? new Date();
  const rule = escrowFeeRuleOf(cfg);
  const titleService: TitleService = input.isKei ? 'kei' : input.titleService === 'standard' ? 'standard' : 'remote';
  const titleRequired = isTitleServiceRequired(input.useEscrow);
  const titleIncluded = titleRequired || !!input.titleOptIn;
  const titleFee = titleIncluded ? titleServiceFee(titleService, cfg) : 0;
  const garageFee = input.garageProof ? cfg.garageProofFee : 0;
  const optionsTotal = titleFee + garageFee + Math.max(0, input.warrantyFee ?? 0) + Math.max(0, input.transportFee ?? 0);
  const quote = computeQuote(
    {
      price,
      useEscrow: input.useEscrow,
      downPayment: input.useLoan ? Math.max(0, input.downPayment ?? 0) : 0,
      optionsTotal,
      useLoan: !!input.useLoan,
      aprPercent: input.aprPercent ?? 0,
      months: input.months ?? 60,
      now,
    },
    cfg,
  );
  const sellerEscrow = sellerSideEscrowFee(price, cfg, !!input.isDealerListing, input.useEscrow, now);
  const regular = regularEscrowFeePerParty(price, rule, input.useEscrow);
  return {
    quote,
    buyerEscrow: quote.escrow,
    sellerEscrow,
    campaignActive: input.useEscrow && isEscrowFeeCampaignActive(rule, now),
    regularBuyerEscrow: regular,
    regularSellerEscrow: input.isDealerListing ? sellerEscrow : regular,
    sellerNet: Math.max(0, price - sellerEscrow),
    titleRequired,
    titleIncluded,
    titleService,
    titleFee,
    garageFee,
    optionsTotal,
  };
}
