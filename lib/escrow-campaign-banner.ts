// トップページの「エスクロー手数料 半額」画像バナーの表示判定と文言（副作用なしのプレーンな定義）。
//
// 表示する条件（すべて満たすときだけ）
// 1. 料金設定のキャンペーン（app_settings.pricing の escrowFeeCampaign）が ON で、終了日前（isEscrowFeeCampaignActive）。
//    → 管理画面でキャンペーンを OFF にすれば消える。
// 2. 日本時間 2027-04-01 00:00 より前（BANNER_END_MS）。バナーの文言・金額は 2027-03-31 までのものを固定で
//    載せているので、設定側で終了日を延ばしてもこのバナーは 2027-03-31 23:59:59 JST で消える。
// 3. 設定上のキャンペーン金額・通常金額がバナーに載せた金額と同じ。管理画面で金額を変えたときに、
//    古い金額の画像バナーを出し続けないため（文字のお知らせ EscrowCampaignBanner は設定の金額で出る）。

import { isEscrowFeeCampaignActive, type EscrowFeeRule } from '@/lib/escrow-fee';

/**
 * 背景写真（Google Flow で生成・文字とロゴなし。左半分がマスタードイエロー #DFAE09 の余白、右に白いSUVとスタッフ）。
 * 元画像 2000×848 の JPEG を WebP（品質80・メタデータなし）にしたもの。
 */
export const ESCROW_CAMPAIGN_BANNER_PHOTO = {
  src: '/images/buymo/escrow-campaign-bg.webp',
  width: 2000,
  height: 848,
  /** 写真の左余白の色（バナーの地の色をこれに合わせる） */
  bg: '#DFAE09',
} as const;

/** バナーを消す瞬間：2027-04-01 00:00:00 JST（= 2027-03-31T15:00:00Z）。 */
export const ESCROW_CAMPAIGN_BANNER_END_MS = Date.parse('2027-04-01T00:00:00+09:00');

export interface EscrowCampaignBannerTier {
  /** 価格帯の表示（例「100万円まで」） */
  range: string;
  /** キャンペーン金額（円・税込・1者あたり） */
  fee: number;
  /** 通常金額（円・税込・1者あたり） */
  regular: number;
  /** 価格帯の上限（設定との照合用。null は上限なし） */
  max: number | null;
}

/** バナーの文言（指定どおり・変えるときは文言と金額の両方をそろえる） */
export const ESCROW_CAMPAIGN_BANNER = {
  heading: 'BUYMO Direct リリースキャンペーン',
  headingBrand: 'BUYMO Direct',
  headingRest: 'リリースキャンペーン',
  until: '2027年3月31日まで',
  subject: 'エスクロー手数料',
  half: '半額',
  both: '買い手・売り手どちらも同じ金額（税込）',
  note: '名義変更代行は通常料金です',
  href: '/escrow',
  tiers: [
    { range: '100万円まで', fee: 9_900, regular: 19_800, max: 1_000_000 },
    { range: '100万円超〜200万円まで', fee: 19_900, regular: 39_800, max: 2_000_000 },
    { range: '200万円超〜400万円まで', fee: 29_900, regular: 59_800, max: 4_000_000 },
    { range: '400万円超', fee: 39_900, regular: 79_800, max: null },
  ] as EscrowCampaignBannerTier[],
} as const;

/** 設定上の金額がバナーの金額と一致するか（区分の境界・キャンペーン金額・通常金額） */
function feesMatch(rule: EscrowFeeRule): boolean {
  const c = rule.campaign;
  const bt = ESCROW_CAMPAIGN_BANNER.tiers;
  if (!c || c.tiers.length !== bt.length || rule.tiers.length !== bt.length) return false;
  return bt.every(
    (t, i) => c.tiers[i].max === t.max && c.tiers[i].fee === t.fee && rule.tiers[i].max === t.max && rule.tiers[i].fee === t.regular,
  );
}

/** 期限だけの判定（日本時間 2027-03-31 23:59:59 までは true）。クライアント側の非表示にも使う。 */
export function isBeforeEscrowCampaignBannerEnd(now: Date = new Date()): boolean {
  return now.getTime() < ESCROW_CAMPAIGN_BANNER_END_MS;
}

/** トップページの画像バナーを出すか */
export function shouldShowEscrowCampaignBanner(rule: EscrowFeeRule, now: Date = new Date()): boolean {
  return isBeforeEscrowCampaignBannerEnd(now) && isEscrowFeeCampaignActive(rule, now) && feesMatch(rule);
}

/** スクリーンリーダー向けのリンク名 */
export function escrowCampaignBannerAriaLabel(): string {
  const b = ESCROW_CAMPAIGN_BANNER;
  return `${b.heading}。${b.until}、${b.subject}が${b.half}。エスクロー決済の詳細ページへ`;
}
