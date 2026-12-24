// 買取加盟（フランチャイズ）申込の計算とラベル。クライアント/サーバー両用（副作用なし）。
import { franchiseInitialCosts, type PricingConfig } from '@/lib/pricing-config';

export type FranchisePaymentMethod = 'invoice' | 'card';

export const PAYMENT_METHOD_LABEL: Record<FranchisePaymentMethod, string> = {
  invoice: '単発請求（銀行振込）',
  card: 'クレジットカード（Square）',
};

export const FRANCHISE_STATUS_LABEL: Record<string, string> = {
  pending: '受付',
  invoiced: '請求済み',
  paid: '入金確認',
  approved: '加盟完了',
  rejected: '見送り',
  cancelled: 'キャンセル',
};

export const FRANCHISE_STATUS_CLS: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-700',
  invoiced: 'bg-blue-100 text-blue-700',
  paid: 'bg-teal-100 text-teal-700',
  approved: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-slate-100 text-slate-500',
  cancelled: 'bg-slate-100 text-slate-500',
};

export type FranchiseFee = {
  joiningFee: number; trainingFee: number; supportFee: number; deposit: number;
  surcharge: number; total: number;
};

/**
 * 加盟時の請求額を計算（すべて税込）。加盟金＋研修費＋開業サポート費＋保証金。
 * カード決済のときだけ、加盟金（税込）に上乗せ率をかけた手数料を足す（研修費・開業サポート費・保証金には上乗せしない）。
 */
export function computeFranchiseFee(cfg: PricingConfig, method: FranchisePaymentMethod): FranchiseFee {
  const c = franchiseInitialCosts(cfg);
  const surcharge = method === 'card' ? Math.round(c.joining * (cfg.squareSurchargeRate || 0)) : 0;
  return { joiningFee: c.joining, trainingFee: c.training, supportFee: c.support, deposit: c.deposit, surcharge, total: c.total + surcharge };
}

/** 請求額の内訳を1行ずつの文にする（受付メール・運営への通知用）。 */
export function franchiseFeeLines(fee: FranchiseFee): string[] {
  const y = (n: number) => `${n.toLocaleString('ja-JP')}円`;
  return [
    `加盟時の合計（税込）：${y(fee.total)}`,
    `内訳：加盟金 ${y(fee.joiningFee)}・研修費 ${y(fee.trainingFee)}・開業サポート費 ${y(fee.supportFee)}・保証金 ${y(fee.deposit)}${fee.surcharge ? `・カード決済の手数料 ${y(fee.surcharge)}` : ''}`,
  ];
}

/**
 * 保存済みの申込の金額を読む。
 * 改定前（2026-12-24 より前）の申込は、合計が「加盟金（税別）＋手数料」だけ。改定後は加盟時の費用すべての税込合計で、
 * 加盟金のほか（研修費・開業サポート費・保証金）の分だけ合計が大きい。記録した金額は書き換えない。
 */
export function readFranchiseBilling(r: { joining_fee: number; surcharge: number; total: number }): { legacy: boolean; others: number; taxLabel: '税込' | '税別' } {
  const others = r.total - r.surcharge - r.joining_fee;
  const legacy = others <= 0;
  return { legacy, others: Math.max(0, others), taxLabel: legacy ? '税別' : '税込' };
}
