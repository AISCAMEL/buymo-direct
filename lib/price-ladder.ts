// AI査定の結果を「価格のはしご」で見せるための計算（目安）。
//   市場の販売相場（参考）＞ ダイレクト販売（いちばん高い）＞ AI査定（基準・すぐ買取）＞ 買取保証（最低保証）
// ダイレクト販売は、相場より少し安く出して早く売れる価格を想定する。
// 実際の金額は、車の情報・写真をいただいたあと本部のプライシングで決める（AI査定がすべてではない）。
import { buybackPriceOf } from '@/lib/buyback';
import { sellerSideEscrowFee } from '@/lib/fees';
import { PRICING_DEFAULTS, type PricingConfig } from '@/lib/pricing-config';

/** ダイレクト販売の目安＝市場の販売相場 × この比率（相場より少し安くして早く売る） */
export const DIRECT_FROM_MARKET = 0.95;

const roundMan = (n: number) => Math.round(n / 10000) * 10000;

export type PriceLadder = {
  market: number;        // 市場の販売相場（参考）
  direct: number;        // ダイレクト販売の目安
  ai: number;            // AI査定（買取の目安・中央）
  aiLower: number;
  aiUpper: number;
  guarantee: number;     // 買取保証（売れなかったときの最低保証）
  directGain: number;    // 直接やりとりの差益（ダイレクト − AI査定）
  escrowFee: number;     // 売り手のエスクロー手数料（エスクロー利用時。買い手と同額の価格帯定額）
  escrowNet: number;     // エスクロー利用時の売り手の受け取り目安（ダイレクト − 売り手のエスクロー手数料）
  escrowGain: number;    // エスクロー利用時の差益（受け取り − AI査定）
};

export function priceLadder(
  r: { est: number; lower: number; upper: number; retailEst: number },
  cfg: PricingConfig = PRICING_DEFAULTS,
  now: Date = new Date(),
): PriceLadder {
  const market = Math.max(0, Math.round(r.retailEst));
  const ai = Math.max(0, r.est);
  // ダイレクトは必ず AI査定より上（はしごの一番上）にする
  const direct = Math.max(roundMan(market * DIRECT_FROM_MARKET), ai + 10000);
  // 買取保証は必ず AI査定より下
  const guarantee = Math.min(buybackPriceOf(r.lower, r.upper), Math.max(0, ai - 10000));
  // 売り手（個人）のエスクロー手数料：買い手と同額の価格帯定額（エスクロー利用時・送金額から差し引く）
  const fee = sellerSideEscrowFee(direct, cfg, false, true, now);
  const escrowNet = Math.max(0, direct - fee);
  return {
    market,
    direct,
    ai,
    aiLower: r.lower,
    aiUpper: r.upper,
    guarantee,
    directGain: direct - ai,
    escrowFee: fee,
    escrowNet,
    escrowGain: escrowNet - ai,
  };
}
