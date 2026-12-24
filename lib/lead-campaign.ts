// 無料登録（スキル/プロ）の加盟店リードへの「買取ビジネスのオファー」ローンチ設定。
// 登録からの経過日数に応じて段階的にオファーを送る。副作用なしのプレーン定義。

/** 各オファーを送るまでの「登録からの経過日数」。1か月・3か月・6か月・12か月。 */
export const OFFER_INTERVALS_DAYS = [30, 90, 180, 365];

/** ローンチ対象とする希望区分（無料・スキル提供トラックのみ。買取加盟希望は対象外）。 */
export const CAMPAIGN_TARGET_WISHES = ['pro', 'undecided'];

export interface LeadOfferStep {
  key: string;
  subject: string;
  heading: string;
  body: string[];
  ctaLabel: string;
  ctaPath: string;
}

/** 段階的なオファー文面（だんだん具体的に買取加盟へ誘導）。 */
export const OFFER_STEPS: LeadOfferStep[] = [
  {
    key: 'intro',
    subject: '【BUYMO】買取で収益を伸ばしませんか？（加盟のご案内）',
    heading: 'スキル提供から、買取ビジネスへ',
    body: [
      'BUYMO ダイレクトにご登録いただきありがとうございます。無料のスキル提供はいかがでしょうか。',
      '実は、加盟店さまが最も収益を伸ばしているのが「買取」です。相場データ・仕入れ・在庫販売までBUYMOが後方支援します。',
      'まずはどんな仕組みか、お気軽にご覧ください。',
    ],
    ctaLabel: '買取加盟の案内を見る',
    ctaPath: '/franchise',
  },
  {
    key: 'learn',
    subject: '【BUYMO】はじめての買取、ゼロから学べます',
    heading: '買取のノウハウ、無料で学べます',
    body: [
      '「買取は難しそう」という方へ。BUYMOには初心者向けの実践講座と、運営が見守る買取コミュニティがあります。',
      '相場の読み方・査定・仕入れの基本から、安心して始められます。',
    ],
    ctaLabel: '買取を学ぶ',
    ctaPath: '/learn',
  },
  {
    key: 'numbers',
    subject: '【BUYMO】低コストで始める買取加盟（費用のご案内）',
    heading: '最小コストで買取を始める',
    body: [
      '店舗も在庫リスクも不要。相場・仕入れ・在庫販売まで、本部のサポートで対応できます。',
      '他社フランチャイズと比べても、参入コストを抑えた設計です。加盟時の費用は合計110万円（税込。加盟金・研修費・開業サポート費・保証金）、月額は55,000円（税別）です。このほかに、車を買い取る資金と1台ごとの出品料・成約手数料がかかります。',
    ],
    ctaLabel: '加盟の案内を見る',
    ctaPath: '/franchise',
  },
  {
    key: 'lastcall',
    subject: '【BUYMO】買取加盟のご案内（まずはご相談を）',
    heading: 'ご不明点はお気軽に',
    body: [
      'ご登録から時間が経ちましたが、買取ビジネスにご興味はございませんか。',
      '条件のご相談だけでも歓迎です。あなたの地域・得意分野に合わせてご案内します。',
    ],
    ctaLabel: '相談・加盟の案内',
    ctaPath: '/franchise',
  },
];

const DAY = 86_400_000;

/**
 * いま送るべきオファーの段階インデックスを返す（なければ null）。
 * offersSent 件送信済みのとき、次（offersSent 番目）の経過日数を満たしていれば送信対象。
 */
export function dueOfferIndex(
  createdAtIso: string,
  offersSent: number,
  now: number = Date.now()
): number | null {
  if (offersSent >= OFFER_INTERVALS_DAYS.length) return null;
  const created = new Date(createdAtIso).getTime();
  if (!Number.isFinite(created)) return null;
  const dueAt = created + OFFER_INTERVALS_DAYS[offersSent] * DAY;
  return now >= dueAt ? offersSent : null;
}

/** 全オファーを送り終えたか。 */
export function isCampaignComplete(offersSent: number): boolean {
  return offersSent >= OFFER_INTERVALS_DAYS.length;
}

// ── 掲載店／FC加盟店申込のステップメール ─────────────────────────────
// 以前は対象が pro/undecided のみで、掲載店（dealer_listing）・FC（dealer_franchise）
// 申込にはステップメールが一切発動しなかった。区分ごとに文面と間隔を分ける。
// 担当対応済み（status が new 以外）・見送り・加盟済みでは送らない（route側で判定）。

export const DEALER_STEP_INTERVALS_DAYS = [1, 3, 7, 14];

export const LISTING_STEPS: LeadOfferStep[] = [
  {
    key: 'listing-documents',
    subject: '【BUYMO掲載店】審査に必要な書類のご案内',
    heading: '審査書類のご準備をお願いします',
    body: [
      'BUYMO掲載店へのお申し込みありがとうございます。審査では事業者情報と書類を確認します。',
      '担当からのご連絡で必要書類をご案内します。お手元に法人・事業者の確認書類と古物商許可証をご準備ください。',
      '料金表などの金額は、審査が通ったあとにお渡しする資料の中でご案内します。',
    ],
    ctaLabel: '掲載店の案内を見る',
    ctaPath: '/for-shops',
  },
  {
    key: 'listing-prepare',
    subject: '【BUYMO掲載店】掲載開始までの準備チェック',
    heading: '掲載開始までの準備',
    body: [
      '掲載開始は、審査→料金表への電子契約同意のあとです。登録・掲載は無料で、固定費はありません。',
      '掲載する在庫の写真と車両情報をご準備いただくと、開始後すぐに掲載できます。',
    ],
    ctaLabel: '掲載店の流れを見る',
    ctaPath: '/for-shops',
  },
  {
    key: 'listing-consult',
    subject: '【BUYMO掲載店】ご不明点はありませんか？',
    heading: 'ご不明点はお気軽に',
    body: [
      '掲載の仕組みや審査の進み具合でご不明点はありませんか。',
      'このメールへのご返信、または電話（050-1721-5674・24時間受付）でご相談いただけます。',
    ],
    ctaLabel: '掲載店の案内を見る',
    ctaPath: '/for-shops',
  },
  {
    key: 'listing-followup',
    subject: '【BUYMO掲載店】その後いかがでしょうか',
    heading: '掲載のご検討状況を教えてください',
    body: [
      'お申し込みから少し時間が経ちました。掲載のご検討状況はいかがでしょうか。',
      '進め方で迷っている点があれば、担当がご相談に乗ります。お気軽にご返信ください。',
    ],
    ctaLabel: '掲載店の案内を見る',
    ctaPath: '/for-shops',
  },
];

export const FRANCHISE_STEPS: LeadOfferStep[] = [
  {
    key: 'fc-documents',
    subject: '【BUYMO FC加盟店】資料とオンライン相談のご案内',
    heading: '資料とオンライン相談のご案内',
    body: [
      'BUYMO FC加盟店へのお申し込みありがとうございます。加盟時の費用は合計110万円（税込）、月額は55,000円（税別）です。内訳は案内ページでご確認いただけます。',
      '担当より事業の資料をお送りし、オンライン相談（30分ほど）の日程をご案内します。資料がまだ届いていない場合は、このメールにご返信ください。',
      '加盟の審査では、事業者情報と書類（本人確認書類、法人は登記簿など）を確認します。',
    ],
    ctaLabel: 'FC加盟店の案内を見る',
    ctaPath: '/fc',
  },
  {
    key: 'fc-benefits',
    subject: '【BUYMO FC加盟店】買取案件の配分と研修について',
    heading: '加盟店の特典のご紹介',
    body: [
      'FC加盟店には、買取案件の配分、加盟店アカデミーの研修、優先表示、問い合わせ単価の優遇があります。',
      '無料オンライン説明会でも全体像をご案内しています。',
    ],
    ctaLabel: '無料オンライン説明会を見る',
    ctaPath: '/seminar',
  },
  {
    key: 'fc-consult',
    subject: '【BUYMO FC加盟店】ご不明点はありませんか？',
    heading: 'ご不明点はお気軽に',
    body: [
      '加盟の仕組みや審査の進み具合でご不明点はありませんか。',
      'このメールへのご返信、または電話（050-1721-5674・24時間受付）でご相談いただけます。',
    ],
    ctaLabel: 'FC加盟店の案内を見る',
    ctaPath: '/fc',
  },
  {
    key: 'fc-followup',
    subject: '【BUYMO FC加盟店】その後いかがでしょうか',
    heading: '加盟のご検討状況を教えてください',
    body: [
      'お申し込みから少し時間が経ちました。加盟のご検討状況はいかがでしょうか。',
      '条件や進め方で迷っている点があれば、担当が個別にご相談に乗ります。お気軽にご返信ください。',
    ],
    ctaLabel: 'FC加盟店の案内を見る',
    ctaPath: '/fc',
  },
];

export interface CampaignPlan {
  track: 'listing' | 'franchise' | 'pro';
  intervalsDays: number[];
  steps: LeadOfferStep[];
  /** 担当対応済み（status が new 以外）で止めるか。掲載店/FCは止める。 */
  stopWhenHandled: boolean;
}

/** 希望区分からステップメールの計画を返す。対象外は null。 */
export function campaignPlanForWish(wish: string | null | undefined): CampaignPlan | null {
  if (wish === 'dealer_listing') {
    return { track: 'listing', intervalsDays: DEALER_STEP_INTERVALS_DAYS, steps: LISTING_STEPS, stopWhenHandled: true };
  }
  if (wish === 'dealer_franchise') {
    return { track: 'franchise', intervalsDays: DEALER_STEP_INTERVALS_DAYS, steps: FRANCHISE_STEPS, stopWhenHandled: true };
  }
  if (wish && CAMPAIGN_TARGET_WISHES.includes(wish)) {
    return { track: 'pro', intervalsDays: OFFER_INTERVALS_DAYS, steps: OFFER_STEPS, stopWhenHandled: false };
  }
  return null;
}

/** ステップメール対象の全希望区分（route の取得条件用）。 */
export const ALL_CAMPAIGN_WISHES = [...CAMPAIGN_TARGET_WISHES, 'dealer_listing', 'dealer_franchise'];

export function dueStepIndex(
  plan: CampaignPlan,
  createdAtIso: string,
  offersSent: number,
  now: number = Date.now(),
  /** 定期処理を動かし始めた日時。それより前に送る日が来ていた回は、送らずに飛ばす */
  since: number = 0,
): number | null {
  const created = new Date(createdAtIso).getTime();
  if (!Number.isFinite(created)) return null;
  for (let i = offersSent; i < plan.intervalsDays.length; i++) {
    const dueAt = created + plan.intervalsDays[i] * DAY;
    if (dueAt < since) continue;
    return now >= dueAt ? i : null;
  }
  return null;
}

export function isPlanComplete(plan: CampaignPlan, offersSent: number): boolean {
  return offersSent >= plan.intervalsDays.length;
}
