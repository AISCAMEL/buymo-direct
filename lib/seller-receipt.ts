// 商品詳細「お支払い目安」に出す「売り手の受取額（参考）」の表示用データ。
// 金額は buyerSimulation（lib/fees.ts）が計算した売り手側の値をそのまま使い、ここでは計算し直さない
// （請求・控除のロジックは lib/escrow-fee.ts が唯一の正。ここは表示の組み立てだけ）。
import { formatYen } from '@/lib/format';

export type SellerFeeKind =
  /** エスクロー利用・キャンペーン料金（通常料金と差がある） */
  | 'campaign'
  /** エスクロー利用・通常料金 */
  | 'regular'
  /** エスクローを利用しない取引（手数料なし） */
  | 'no-escrow'
  /** 加盟店の出品（売り手側のエスクロー手数料 0 円） */
  | 'dealer';

export interface SellerReceipt {
  kind: SellerFeeKind;
  /** 車両価格 */
  price: number;
  /** いまの条件で売り手から差し引くエスクロー手数料 */
  fee: number;
  /** 通常料金での売り手のエスクロー手数料（キャンペーンでないときは fee と同じ） */
  regularFee: number;
  /** 受取額（車両価格 − fee） */
  net: number;
  /** キャンペーン終了後（通常料金）の受取額。キャンペーンで差があるときだけ */
  regularNet: number | null;
  /** 受取額が車両価格と同じ（手数料 0 円） */
  netEqualsPrice: boolean;
}

export interface SellerReceiptInput {
  price: number;
  useEscrow: boolean;
  isDealerListing: boolean;
  /** buyerSimulation の sellerEscrow / regularSellerEscrow / sellerNet / campaignActive */
  sellerEscrow: number;
  regularSellerEscrow: number;
  sellerNet: number;
  campaignActive: boolean;
}

export function sellerReceipt(i: SellerReceiptInput): SellerReceipt {
  const price = Math.max(0, Math.floor(Number(i.price) || 0));
  const fee = Math.max(0, i.sellerEscrow);
  const net = Math.max(0, i.sellerNet);
  const kind: SellerFeeKind = !i.useEscrow
    ? 'no-escrow'
    : i.isDealerListing
      ? 'dealer'
      : i.campaignActive && i.regularSellerEscrow !== fee
        ? 'campaign'
        : 'regular';
  const regularFee = kind === 'campaign' ? Math.max(0, i.regularSellerEscrow) : fee;
  return {
    kind,
    price,
    fee,
    regularFee,
    net,
    regularNet: kind === 'campaign' ? Math.max(0, price - regularFee) : null,
    netEqualsPrice: fee === 0 && net === price,
  };
}

/** 差し引く金額の表示（0 円は「0円」、それ以外は「−¥19,900」の形）。 */
export function minusYen(n: number): string {
  return n > 0 ? `−${formatYen(Math.floor(n))}` : '0円';
}
