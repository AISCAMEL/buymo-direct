// 車両価格の近くに出す消費税の説明（一覧・車両詳細・/escrow で共通）。
// 表示価格はこれまでどおり支払う車両価格（販売店は税込）。ここでは計算も加算もしない。
import { sellerKind } from '@/lib/listing-kind';

type Seller = { dealer_id?: string | null; listing_type?: string | null };

/** 一覧のカード用（短い1行）。代行（proxy）は売主が案件ごとに違うため出さない。 */
export function taxShortNote(l: Seller): string | null {
  const k = sellerKind(l);
  if (k === 'dealer') return '税込（販売店が定める消費税を含む）';
  if (k === 'user') return '個人間売買（消費税の対象外）';
  return null;
}

/** 車両詳細の価格の見出し。個人の出品は消費税の対象外なので「税込」と書かない。 */
export function priceHeading(l: Seller): string {
  return sellerKind(l) === 'user' ? '車両価格' : '車両価格（税込）';
}

/** 車両詳細の価格のすぐ下に出す説明。 */
export function taxNote(l: Seller, taxStatus?: string | null): string | null {
  const k = sellerKind(l);
  if (k === 'dealer') {
    return taxStatus === 'exempt'
      ? '販売店の在庫です。この販売店は免税事業者として登録されています。税の扱いと諸費用は、お見積りで販売店にご確認ください。'
      : '販売店の在庫を個人の方が購入する場合も、販売店が定める消費税がかかります。表示価格は消費税を含む税込です。諸費用と税の内訳は、お見積りで販売店にご確認ください。';
  }
  if (k === 'user') return '個人どうしの売買のため、車両価格に消費税はかかりません（BUYMOの手数料は税込です）。';
  return null;
}
