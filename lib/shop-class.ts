// 店舗・出品者の区分（第1段階：表示のモック用の定義）。
//   franchise: BUYMO加盟店（加盟店募集LPから加盟したお店）
//   listing  : BUYMO掲載店（BUYMO Direct に在庫を載せる外部の販売店・買取店）
//   direct   : BUYMO直営（BUYMO本店）
//   user     : 個人（個人オーナーの出品）
// まだDBに区分の列が無いので、実データの区分判定には使わない（/mock 配下のサンプル表示だけで使う）。
// 第2段階で dealers に区分を持たせたら、ここの表示定義をそのまま実データに使う。

export type ShopClass = 'franchise' | 'listing' | 'direct';
export type SellerClass = ShopClass | 'user';

export const SELLER_CLASS_LABEL: Record<SellerClass, string> = {
  franchise: 'BUYMO加盟店',
  listing: 'BUYMO掲載店',
  direct: 'BUYMO直営',
  user: '個人',
};

/** 車両詳細の価格の上などに出す短い補足。 */
export const SELLER_CLASS_NOTE: Record<SellerClass, string> = {
  franchise: 'BUYMOの研修を受けたBUYMO加盟店が出品しています。',
  listing: 'BUYMO Directに掲載している販売店・買取店が出品しています。',
  direct: 'BUYMO本店が出品・販売しています。',
  user: '個人のオーナーが出品しています。',
};

/** 区分の説明（店舗ページ・一覧の「区分について」）。 */
export const SHOP_CLASS_ABOUT: Record<ShopClass, string> = {
  franchise: 'BUYMOの看板で車の買取・販売を行うお店です。BUYMOの研修を受け、査定や手続きはBUYMOの担当者と確認しながら進めます。',
  listing: 'BUYMO Directに在庫を掲載している、中古車の販売店・買取店です。取引・保証の条件はお店ごとに異なりますので、詳しくはお店にご確認ください。',
  direct: 'BUYMOを運営する合同会社アイズのお店です。',
};

export const SELLER_CLASS_BADGE_CLS: Record<SellerClass, string> = {
  franchise: 'bg-gold-500 text-[#2E2408]',
  listing: 'bg-navy-600 text-white',
  direct: 'bg-navy-800 text-white',
  user: 'bg-emerald-500 text-white',
};

/** 一覧の並び順（仮置き：直営 → 加盟店 → 掲載店。優先表示の強さは未決定）。 */
export const SHOP_CLASS_ORDER: ShopClass[] = ['direct', 'franchise', 'listing'];

export function isShopClass(v: unknown): v is ShopClass {
  return v === 'franchise' || v === 'listing' || v === 'direct';
}
