// 個人間売買の契約書に入れる金額。取引の記録と食い違っていないかの確認にも使う。
import type { Fields } from '@/lib/contracts/templates';

const KEYS = [['price', 'amount'], ['escrow_fee', 'escrow_fee'], ['seller_fee', 'seller_fee'], ['title_fee', 'title_fee'], ['options_total', 'options_total']] as const;

export function escrowNumbers(tx: Record<string, unknown>): Fields {
  return Object.fromEntries(KEYS.map(([k, c]) => [k, String(Math.round(Number(tx[c]) || 0))]));
}
export function sameNumbers(f: Fields, n: Fields): boolean {
  return KEYS.every(([k]) => (f[k] ?? '') === n[k]);
}
