// エスクロー取引の「買主のお支払い合計」を1か所で計算する（画面・決済・領収書・CSV・管理画面で共通）。
import { INSTALLMENT_FEE, installmentFeeFor } from '@/lib/constants';
import { loanFee } from '@/lib/fees';
import type { PricingConfig } from '@/lib/pricing-config';
import type { PaymentMethod } from '@/lib/types';

export type EscrowAmounts = {
  amount?: number | null;
  escrow_fee?: number | null;
  title_fee?: number | null;
  options_total?: number | null;
  installment_fee?: number | null;
  loan_fee?: number | null;
  coupon_discount?: number | null;
};

const n = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** 小計：車両代金＋エスクロー手数料＋名義変更＋追加オプション（カードの上限額・手数料の計算に使う）。 */
export function escrowSubtotal(t: EscrowAmounts): number {
  return n(t.amount) + n(t.escrow_fee) + n(t.title_fee) + n(t.options_total);
}

/** 買主のお支払い合計：小計＋カード手数料＋ローン手数料−クーポン。 */
export function escrowBuyerTotal(t: EscrowAmounts): number {
  return Math.max(0, escrowSubtotal(t) + n(t.installment_fee) + n(t.loan_fee) - n(t.coupon_discount));
}

/** 2回払いの各回の金額（1回目に端数を寄せる）。 */
export function splitInTwo(total: number): [number, number] {
  const first = Math.ceil(total / 2);
  return [first, total - first];
}

export type CouponRule = { type: string; value: number; min_amount?: number | null };

/** クーポンの割引額（小計が対象）。対象金額に満たないときは 0。 */
export function couponDiscountFor(c: CouponRule | null | undefined, subtotal: number): number {
  if (!c || subtotal <= 0 || subtotal < n(c.min_amount)) return 0;
  const raw = c.type === 'fixed' ? c.value : Math.round((subtotal * c.value) / 100);
  return Math.max(0, Math.min(Math.round(raw), subtotal));
}

/** 支払い方法・回数から、カード手数料とローン手数料を決める。 */
export function escrowMethodFees(
  t: EscrowAmounts & { payment_method?: PaymentMethod | null; installment_count?: number | null },
  cfg: PricingConfig,
): { installment_fee: number; loan_fee: number } {
  const subtotal = escrowSubtotal(t);
  const method = t.payment_method ?? null;
  return {
    installment_fee: t.installment_count === 2 ? INSTALLMENT_FEE : installmentFeeFor(method, subtotal),
    loan_fee: method === 'loan' ? loanFee(subtotal, cfg) : 0,
  };
}
