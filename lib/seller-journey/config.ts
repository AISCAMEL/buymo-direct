// 査定提示 → チャレンジ提案（ダイレクト出品）→ 出品中のケア → 売れなかったときの買取保証 の設定。
// 日数・費用・リマインダーの文面はすべてここに集約する（コードの各所に散らさない）。
//
// 変更方法：Vercel の環境変数で上書き（無ければ下のデフォルト）。変更は「新しく提示・合意する案件」から反映され、
// 提示済み・合意済みの案件は、提示時点の条件のスナップショット（appraisal_offers.snapshot / seller_journeys.terms）を使い続ける。
//
// 2026-12-15 事業判断で確定：金額の有効期限7日・出品/保証期間30日・保証を使うか決める期限7日・費用の内訳・14日目に5%値下げ・
// 出品中の走行距離上限1,000km ほかの保証条件と文言（環境変数での変更はそのまま可能）。法務の最終確認は別途（docs/seller-journey.md）。
import { GUARANTEE_DAYS } from '@/lib/buyback';
import { PRICING_DEFAULTS } from '@/lib/pricing-config';

/** 機能フラグ：off＝使わない／pilot＝担当者が「試験運用」にした案件だけお客様に見せる／on＝全件 */
export type JourneyMode = 'off' | 'pilot' | 'on';

export type ReminderTemplate = {
  /** 識別子（冪等キーに使う。変えると別のリマインダー扱い） */
  key: string;
  /** 基準：出品開始からの日数（start）／出品期限からの日数（end。負＝前） */
  from: 'start' | 'end';
  days: number;
  title: string;
  /** {car} {listPrice} {daysLeft} {until} {claimUntil} {views} {inquiries} {offers} を差し込み */
  body: string;
  /** 担当者の対応期限（このリマインダーから何日以内に担当者が連絡するか） */
  staffDueDays: number;
};

export type PriceStep = { afterDays: number; percent: number };

export type JourneyConfig = {
  mode: JourneyMode;
  /** 金額の有効期限（選択期限）：提示から何日 */
  offerValidDays: number;
  /** 出品期間＝買取保証の対象期間（1ヶ月売り切り目安）。既存の買取保証（lib/buyback GUARANTEE_DAYS）と同じ */
  listingDays: number;
  /** 出品期限を過ぎてから、買取保証を使うかを決められる期限（日） */
  claimDays: number;
  /** 費用（売り手負担の目安）。0 円の項目も内訳に出す */
  fees: { label: string; amount: number; when: 'sold' | 'always' | 'guarantee' }[];
  /** 出品合意時にあらかじめ決めておく値下げの段取り（出品開始からの日数・下げ幅％） */
  priceSteps: PriceStep[];
  reminders: ReminderTemplate[];
  /** 条件・規約の版（合意の記録に残す） */
  termsVersion: string;
};

const DEFAULT_REMINDERS: ReminderTemplate[] = [
  { key: 'start', from: 'start', days: 0, staffDueDays: 1, title: '出品を開始しました',
    body: '{car}をダイレクト販売に出品しました。出品価格は{listPrice}、出品期限は{until}です。進み具合はマイページでいつでも確認できます。' },
  { key: 'week1', from: 'start', days: 7, staffDueDays: 2, title: '出品1週目のご報告',
    body: '{car}の出品から1週間たちました。閲覧 {views}件・お問い合わせ {inquiries}件・価格の相談 {offers}件です。出品期限まで残り{daysLeft}日です。' },
  { key: 'week2', from: 'start', days: 14, staffDueDays: 2, title: '出品2週目のご報告と価格の見直し',
    body: '{car}の出品から2週間たちました。閲覧 {views}件・お問い合わせ {inquiries}件・価格の相談 {offers}件です。合意いただいた段取りに沿って、価格の見直しをご相談します（残り{daysLeft}日）。' },
  { key: 'near', from: 'end', days: -5, staffDueDays: 1, title: '出品期限が近づいています',
    body: '{car}の出品期限（{until}）まで残り{daysLeft}日です。期限までに売れなかった場合は、買取保証の金額で買い取るか、見送るかをお選びいただけます。' },
  { key: 'due', from: 'end', days: 0, staffDueDays: 1, title: '出品期限になりました',
    body: '{car}の出品期限になりました。買取保証の金額で買い取るか、見送るかを、{claimUntil}までにマイページでお選びください。' },
];

function int(v: string | undefined, d: number, min = 0, max = 3650): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : d;
}

function json<T>(v: string | undefined, d: T, ok: (x: unknown) => boolean): T {
  if (!v) return d;
  try { const x = JSON.parse(v) as unknown; return ok(x) ? (x as T) : d; } catch { return d; }
}

/** 設定を読む（引数で環境変数を差し替え可能＝テスト用） */
export function journeyConfig(env: Record<string, string | undefined> = process.env): JourneyConfig {
  const mode = (['off', 'pilot', 'on'] as const).find((m) => m === env.SELLER_JOURNEY_MODE) ?? 'pilot';
  return {
    mode,
    offerValidDays: int(env.OFFER_VALID_DAYS, 7, 1, 60),
    listingDays: int(env.LISTING_DAYS, GUARANTEE_DAYS, 7, 180),
    claimDays: int(env.GUARANTEE_CLAIM_DAYS, 7, 1, 60),
    fees: json(env.SELLER_JOURNEY_FEES, [
      { label: '出品手数料', amount: 0, when: 'always' },
      { label: '写真撮影・掲載作業', amount: 0, when: 'always' },
      { label: '売れたときの成約手数料（エスクロー手数料）', amount: -1, when: 'sold' },
      { label: '名義変更（買い手負担）', amount: 0, when: 'sold' },
      { label: '買取保証を使うときの陸送費（遠方の場合の目安）', amount: -2, when: 'guarantee' },
    ], Array.isArray),
    priceSteps: json(env.SELLER_JOURNEY_PRICE_STEPS, [{ afterDays: 14, percent: 5 }], Array.isArray),
    reminders: json(env.SELLER_JOURNEY_REMINDERS, DEFAULT_REMINDERS, Array.isArray),
    termsVersion: env.SELLER_JOURNEY_TERMS_VERSION || '2026-12-確定1',
  };
}

/** 費用の特別値：-1＝出品価格に応じたエスクロー手数料、-2＝地域に応じた陸送費の目安 */
export const FEE_ESCROW = -1;
export const FEE_TRANSPORT = -2;
export const ESCROW_TIERS = PRICING_DEFAULTS.escrowTiers;

/** 提示時点で分かるようにする「買取保証の条件」（対象外・金額が変わる条件）。2026-12-15 確定（法務の最終確認は別途） */
export const GUARANTEE_CONDITIONS: string[] = [
  '出品期間中の走行距離は、提示時点から{maxKm}kmまでにしてください（超えた場合は保証額を見直します）。',
  '出品中の事故・故障・傷の増加、修復歴や不具合の申告漏れがあった場合は、保証額の見直し、または保証の対象外になります。',
  '車検証の名義がご本人でない場合、ローンの残りがある場合、所有権留保がある場合は、解除の手続きが済むまで保証の対象外です。',
  '必要書類がそろわない場合や、車検が切れて公道を走れない場合は、引き取りの費用を差し引くことがあります。',
  '保証の対象は個人のお客様の車に限ります。保証額の確定は担当者の承認後です。',
];
export const MAX_KM_DURING_LISTING = 1000;
