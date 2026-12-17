// AI電話（自動音声による確認電話）の設計。法務最終確認前の案（モック・Preview用）。
// 画面（/mock/ops/ai-calls・立場別マイページ）と docs/legal/12-ai-calls.md が参照する。
//
// 考え方：
// - AIは「お知らせ・確認・日程調整・聞き取り・リマインド」だけをする。
// - 金額の確定・提示・交渉、可否の判断、否決理由、督促の最終対応、クレーム、解約・返金の相談はAIにさせない。
//   これらに触れたら、その場で担当者（本部担当者・SV）へ引き継ぐ。
// - 冒頭で必ず「AI（自動音声）であること」を伝え、録音・記録への同意を得る。同意がなければ録音せず終了し、担当者から連絡する。
// - 本人確認ができるまで、取引の中身（車・金額・書類の内容）を話さない（誤認防止）。
// - 料金・保証金・月額などの金額は、電話では読み上げない（マイページの明細だけ。金額は未確定）。
// - AI電話サービスの選定・契約はしていない（費用がかかる前に候補と見込みを報告する）。
//
// 見本の日付は jpDay() で計算する（手書きの曜日を禁止するテストあり）。

import { jpDay } from './sample-date';

export type AiAudience = 'kaitori' | 'c2c_seller' | 'c2c_buyer' | 'listing' | 'franchise_review' | 'franchise' | 'sv' | 'hq';
export type HandoffTo = 'staff' | 'hq' | 'sv';
export const HANDOFF_LABEL: Record<HandoffTo, string> = { staff: '担当者', hq: '本部担当者', sv: 'SV' };

export type Task = { key: string; label: string };
export type Handoff = { key: string; label: string; to: HandoffTo };
export type ScriptLine = { step: string; say: string };
export type Tone = 'todo' | 'wait' | 'done' | 'alert' | 'info';

export type AiCallPattern = {
  audience: AiAudience;
  label: string;
  /** customer＝お客様へ電話／business＝事業者へ電話／internal＝運営への知らせ（お客様には電話しない） */
  kind: 'customer' | 'business' | 'internal';
  aiTasks: Task[];
  handoffs: Handoff[];
  /** 台本の本文（共通の冒頭・締めの間に入る）。{ } は差し込み */
  script: ScriptLine[];
  /** 共通の記録項目に加えて残すもの */
  recordExtra: string[];
  myPage: {
    /** マイページに出す状態（チップ） */
    status: { label: string; tone: Tone }[];
    /** 次のAI電話の予定（internal は無し） */
    nextCall?: { when: string; purpose: string };
    /** 切り替えの導線（ボタン） */
    switchTo: { label: string; to: HandoffTo; note?: string }[];
    /** 直近の通話（要約） */
    recent?: { when: string; purpose: string; result: string; tone: Tone }[];
    /** 運営向け：AIが拾った要対応 */
    watch?: { label: string; count: string; tone: Tone; to: HandoffTo }[];
  };
  notify: { before: string; after: string; handoff: string };
};

/** 全立場で必ず担当者へ引き継ぐ（AIは判断・交渉しない） */
export const UNIVERSAL_HANDOFF: Handoff[] = [
  { key: 'ask_human', label: '「担当者と話したい」と言われた（いつでも・理由は聞かない）', to: 'staff' },
  { key: 'money', label: '金額の確定・変更・交渉・値引きの話になった', to: 'staff' },
  { key: 'complaint', label: '不満・苦情・強い口調・トラブルの申し出', to: 'staff' },
  { key: 'cancel_refund', label: 'キャンセル・返金・解約・契約の取り消しの話', to: 'staff' },
  { key: 'identity', label: '本人確認ができない／本人以外が出た', to: 'staff' },
  { key: 'no_consent', label: '録音・記録に同意されない', to: 'staff' },
  { key: 'unclear', label: '2回続けて聞き取れない・話がかみ合わない', to: 'staff' },
  { key: 'urgent', label: '事故・体調・安全にかかわる話', to: 'staff' },
  { key: 'legal', label: '法律・税金の判断を求められた', to: 'staff' },
];

/**
 * AI電話の発信番号。**未確定（見本）**。
 * 050-1721-5674 は lib/contact.ts にあるBUYMO公式のお問い合わせ窓口（受ける番号）で、
 * AI電話の発信に使えるかは、AI電話サービスと回線を選んだ後に確認する。決まるまで実番号として表示しない。
 */
export const CALLER_ID = { number: null as string | null, label: '発信番号：未確定（見本）' };

/** AIにさせないこと（全立場共通） */
export const AI_NEVER: string[] = [
  '金額を確定・提示・約束しない（査定額・料金・保証金・月額・手数料・単価・返金額を読み上げない）',
  '交渉しない（値引き・条件の変更・支払い時期の変更に応じない）',
  '可否を判断しない（加盟・審査・キャンセル・返金・申立ての結論を言わない）',
  '否決・不採用の理由を伝えない',
  '督促の最終対応をしない（未払いは「明細のご案内」まで）',
  '申告相違・状態相違を判定しない（事実の聞き取りと引き継ぎまで）',
  '口座番号・暗証番号・カード番号・マイナンバー・パスワードを聞かない',
  '勧誘・営業の電話にAIを使わない（取引中・審査中の確認連絡だけ）',
];

/** 共通の冒頭（AIの明示・録音の同意・本人確認） */
export const OPENING: ScriptLine[] = [
  { step: 'AIの明示', say: 'こちらはBUYMOの自動音声（AI）です。担当者ではありません。{目的の一言}のご確認でお電話しました。' },
  { step: '録音の同意', say: 'この通話は内容の確認のため録音し、要約をマイページと担当者に残します。よろしいですか？（「いいえ」の場合は録音せずに終了し、担当者から改めてご連絡します）' },
  { step: '本人確認', say: '{お名前}様ご本人でしょうか。確認のため、受付番号の下4桁をお願いします。（一致するまで取引の中身は話さない）' },
  { step: '切り替えの案内', say: '途中で担当者と話したい場合は、いつでも「担当者」とおっしゃってください。' },
];

/** 共通の締め */
export const CLOSING: ScriptLine[] = [
  { step: '要約の読み上げ', say: '本日の内容を確認します。{要約}。この内容をマイページに残します。' },
  { step: '問い合わせ先', say: 'ご不明な点はマイページ、LINE、またはお電話（お問い合わせ窓口 050-1721-5674）でお問い合わせください。BUYMOから口座番号や暗証番号をお電話で伺うことはありません。' },
];

/** 本人確認ができない・本人以外が出た場合（誤認防止） */
export const NOT_IDENTIFIED: ScriptLine = {
  step: '本人確認ができない場合',
  say: '失礼しました。改めてご本人様あてにご連絡します。（用件・車・金額・書類の内容は伝えずに終了。担当者へ引き継ぐ）',
};

/** AIであることの明示・同意・個人情報・誤認防止のルール（文書12と画面で同じものを出す） */
export const PRINCIPLES: { title: string; items: string[] }[] = [
  {
    title: 'AIであることの明示',
    items: [
      '通話の最初に「BUYMOの自動音声（AI）です。担当者ではありません」と伝える。人のふりをしない',
      '前日の予告（LINE・メール・マイページ）にも「AI（自動音声）から電話します」と書く',
      '発信番号は未確定（見本）。BUYMOの公式番号（050-1721-5674・お問い合わせ窓口）から発信できるかは、AI電話サービスと回線を選んだ後に確認する。決まった番号は前日の予告とマイページの予定に出し、照らし合わせられるようにする',
    ],
  },
  {
    title: '録音・記録への同意',
    items: [
      '契約・登録時に、AI電話と録音・要約の記録があることを説明し、同意を得る（規約と個人情報の利用目的に書く）',
      '通話ごとに冒頭で改めて同意を確認する。同意がなければ録音せず、その場で終了して担当者から連絡する',
      'マイページの「AIからの電話を止める」でいつでも止められる。止めた後は担当者の電話かメッセージで連絡する',
    ],
  },
  {
    title: '個人情報の扱い',
    items: [
      '録音・文字起こし・要約は、取引・審査の連絡のためだけに使う。広告・学習には使わない（AI電話サービスとの契約で学習利用を禁止）',
      '保存期間は取引の記録と同じ扱い（期間は法務確認後に確定）。期間を過ぎたら録音を消し、要約だけを残す',
      'AI電話サービスは個人情報の取扱いの委託先として管理する（契約・安全管理・海外のサーバーかどうかの確認）',
      '口座番号・暗証番号・カード番号・マイナンバー・パスワードは聞かない。言われても記録から伏せる',
    ],
  },
  {
    title: '誤認防止',
    items: [
      '本人確認（お名前＋受付番号の下4桁）ができるまで、車・金額・書類の中身を話さない',
      '留守番電話には用件の中身を残さない（「BUYMOからのご連絡です。マイページをご確認ください」まで）',
      '「担当者が決めること」をAIが話しそうになったら、決まった言い方で引き継ぐ（「その点は担当者からご説明します」）',
      'AIの要約は「確定したこと」ではなく「お話の記録」と表示する。確定は担当者がマイページで行う',
    ],
  },
  {
    title: '金額・交渉の線引き',
    items: [
      '金額は電話で読み上げない。マイページの明細・提示画面だけに出す（料金・保証金・月額・手数料・単価は未確定）',
      '値引き・条件・支払い時期の話は、聞き取りだけして担当者へ引き継ぐ',
    ],
  },
];

/** 発信のルール（時間帯・回数） */
export const CALL_RULES: string[] = [
  'かける時間：お客様は9:00〜19:00、事業者は登録の営業時間内（日曜・祝日は事前に希望があるときだけ）',
  '不在のとき：留守番電話は中身を残さず、最大2回まで（間隔は半日以上）。3回目はかけずにLINE・メール・マイページで案内',
  '同じ用件で1日に2回以上かけない。夜間・早朝にはかけない',
  'AIが引き継いだ案件は、担当者が2営業日以内（案）に連絡する。引き継ぎ待ちはマイページと運営の画面に出る',
];

/** 通話の結果 */
export type Outcome = 'completed' | 'handoff' | 'no_answer' | 'callback' | 'opt_out';
export const OUTCOME_LABEL: Record<Outcome, string> = {
  completed: '確認できた',
  handoff: '担当者へ引き継ぎ',
  no_answer: '不在（再架電予定）',
  callback: '折り返し希望',
  opt_out: 'AI電話を止めた',
};

/** 通話の記録（1回の電話につき1件） */
export type AiCallRecord = {
  id: string;
  audience: AiAudience;
  caseRef: string;
  /** その立場の aiTasks の key */
  purpose: string;
  scheduledAt: string;
  calledAt?: string;
  /** 冒頭でAIであることを伝えたか */
  disclosed: boolean;
  consent: 'agreed' | 'declined' | 'none';
  identity: 'confirmed' | 'unconfirmed' | 'none';
  outcome: Outcome;
  /** 要約（金額は書かない） */
  summary: string;
  handoffTo?: HandoffTo;
  handoffReason?: string;
  nextAction: string;
  /** 録音を残したか（同意がない場合は false） */
  recorded: boolean;
};

/** 共通の記録項目（画面・文書の説明用） */
export const RECORD_FIELDS: { k: string; v: string }[] = [
  { k: '受付番号・立場・用件', v: 'どの取引・審査の、どの用件の電話か' },
  { k: '予定・発信日時', v: '前日に知らせた予定と、実際にかけた日時' },
  { k: 'AIの明示', v: '冒頭で伝えたか（伝えていない記録は「完了」にできない）' },
  { k: '録音の同意', v: '同意／不同意。不同意なら録音しない' },
  { k: '本人確認', v: '確認できた／できない（できないと中身は話さない）' },
  { k: '結果', v: '確認できた／担当者へ引き継ぎ／不在／折り返し希望／AI電話を止めた' },
  { k: '要約', v: 'お話の記録（確定事項ではない）。金額は書かない' },
  { k: '引き継ぎ', v: '引き継ぎ先（担当者・本部担当者・SV）と理由' },
  { k: '次の対応', v: '担当者の連絡期限・再架電の予定など' },
];

/** 記録の点検（保存前に必ず通す）。問題があれば理由を返す */
export function checkRecord(r: AiCallRecord, patterns: AiCallPattern[] = AI_CALL_PATTERNS): string[] {
  const errs: string[] = [];
  const p = patterns.find((x) => x.audience === r.audience);
  if (!p) errs.push('立場が不明');
  else if (p.kind === 'internal') errs.push('運営向けはお客様・事業者への電話の記録を作らない');
  else if (!p.aiTasks.some((t) => t.key === r.purpose)) errs.push('AIに任せていない用件');
  const answered = r.outcome !== 'no_answer';
  if (answered && !r.disclosed) errs.push('AIであることを伝えていない');
  if (r.consent !== 'agreed' && r.recorded) errs.push('同意がないのに録音している');
  if (r.outcome === 'completed') {
    if (r.consent !== 'agreed') errs.push('同意がないのに「確認できた」にしている');
    if (r.identity !== 'confirmed') errs.push('本人確認ができていないのに「確認できた」にしている');
  }
  if ((r.consent === 'declined' || r.identity === 'unconfirmed') && r.outcome === 'completed') errs.push('担当者へ引き継ぐべき');
  if (r.outcome === 'handoff' && (!r.handoffTo || !r.handoffReason)) errs.push('引き継ぎ先と理由がない');
  if (/[0-9０-９][0-9０-９,，]*\s*(円|万円)|¥|￥/.test(r.summary)) errs.push('要約に金額を書いている');
  return errs;
}

/** 用件・話題を、AIが扱ってよいか、誰に引き継ぐかに振り分ける。知らない話題は必ず担当者へ（安全側） */
export function routeTopic(audience: AiAudience, key: string): { by: 'ai' } | { by: 'human'; to: HandoffTo; label: string } {
  const p = AI_CALL_PATTERNS.find((x) => x.audience === audience);
  const u = UNIVERSAL_HANDOFF.find((h) => h.key === key);
  const fallback: HandoffTo = audience === 'listing' || audience === 'franchise' || audience === 'franchise_review' ? 'hq' : 'staff';
  if (u) return { by: 'human', to: u.to === 'staff' ? fallback : u.to, label: u.label };
  const h = p?.handoffs.find((x) => x.key === key);
  if (h) return { by: 'human', to: h.to, label: h.label };
  if (p && p.kind !== 'internal' && p.aiTasks.some((t) => t.key === key)) return { by: 'ai' };
  return { by: 'human', to: fallback, label: 'AIに任せていない話題' };
}

const D18 = jpDay('2026-12-18');
const D19 = jpDay('2026-12-19');
const D22 = jpDay('2026-12-22');
const D16 = jpDay('2026-12-16');
const D17 = jpDay('2026-12-17');

export const AI_CALL_PATTERNS: AiCallPattern[] = [
  // ── 買取のお客様 ─────────────────────────
  {
    audience: 'kaitori',
    label: '買取のお客様',
    kind: 'customer',
    aiTasks: [
      { key: 'appraisal_check', label: '査定の内容確認（申告内容の聞き取り・写真の追加のお願い）' },
      { key: 'pickup', label: '引取の日時の調整' },
      { key: 'docs_missing', label: '書類の不足のご案内' },
      { key: 'progress', label: '名義変更・お振込みの進み具合のご連絡' },
    ],
    handoffs: [
      { key: 'price_fix', label: '金額の確定・査定額の説明', to: 'staff' },
      { key: 'mismatch', label: '申告と違う点の扱い（申告相違）', to: 'staff' },
      { key: 'cancel_nego', label: 'キャンセル・条件の交渉', to: 'staff' },
    ],
    script: [
      { step: '用件', say: '{車名}のお手続きで、印鑑登録証明書がまだ届いていないようです。' },
      { step: '確認', say: 'マイページから撮影して送るか、郵送するか、どちらがよろしいですか？' },
      { step: '日程', say: '書類がそろった後の引取は、{候補日1}と{候補日2}のどちらがご都合よいですか？' },
      { step: '線引き', say: '（金額・キャンセルの話が出たら）その点は担当者からご説明します。担当者からのご連絡でよろしいですか？' },
    ],
    recordExtra: ['書類ごとの提出方法（撮影・郵送）', '引取の希望日時（確定は担当者）'],
    myPage: {
      status: [{ label: '書類1点不足', tone: 'todo' }, { label: 'AIから確認電話予定', tone: 'wait' }],
      nextCall: { when: `${D18} 17:00ごろ`, purpose: '書類の不足と引取日時の確認' },
      switchTo: [{ label: '担当者と話す', to: 'staff', note: '金額・キャンセルのご相談はこちら' }],
      recent: [{ when: `${D16} 15:10`, purpose: '査定の内容確認', result: '確認できた（走行距離・修復歴の申告を記録）', tone: 'done' }],
    },
    notify: {
      before: '前日：LINE・メール「明日17時ごろ、BUYMOの自動音声（AI）から書類の確認でお電話します（発信番号：未確定・見本）」',
      after: '通話後：要約をマイページに表示し、LINEで「確認内容をマイページに残しました」',
      handoff: '引き継ぎ時：「担当者から2営業日以内（案）にご連絡します」をマイページとLINEに表示',
    },
  },
  // ── 個人売買の売る側 ─────────────────────
  {
    audience: 'c2c_seller',
    label: '個人売買の売る側',
    kind: 'customer',
    aiTasks: [
      { key: 'photo_missing', label: '写真の不足のご案内' },
      { key: 'price_confirm', label: '希望価格の確認（いまの掲載価格のままでよいか。数字は読み上げない）' },
      { key: 'inquiry_notice', label: '問い合わせが届いたお知らせ' },
      { key: 'handover', label: '引渡しの日時・場所の調整' },
    ],
    handoffs: [
      { key: 'price_final', label: '価格交渉の最終判断・値下げの相談', to: 'staff' },
      { key: 'trouble', label: '買い手とのトラブル・申立て', to: 'staff' },
    ],
    script: [
      { step: '用件', say: 'ご出品中の{車名}に、買い手の方から問い合わせが届いています。' },
      { step: '確認', say: 'いまの掲載価格のままで進めてよろしいですか？（変える場合はマイページから。相談は担当者へ）' },
      { step: '日程', say: '引渡しは{候補日1}・{候補日2}のどちらがご都合よいですか？買い手の方にお伝えします。' },
      { step: '線引き', say: '（値下げ交渉・トラブルの話が出たら）その点は担当者からご連絡します。' },
    ],
    recordExtra: ['価格をそのままにするか（数字は記録しない）', '引渡しの希望日時・場所'],
    myPage: {
      status: [{ label: '名義変更の書類2点', tone: 'todo' }, { label: 'AIから確認電話予定', tone: 'wait' }],
      nextCall: { when: `${D19} 10:30ごろ`, purpose: '名義変更の書類のご案内' },
      switchTo: [{ label: '担当者と話す', to: 'staff', note: '価格の相談・トラブルはこちら' }],
      recent: [{ when: `${D16} 11:00`, purpose: '引渡しの日時の調整', result: '確認できた（引渡し日を買い手に連絡済み）', tone: 'done' }],
    },
    notify: {
      before: '前日：LINE・メールで、AIから電話する日時と用件',
      after: '通話後：要約をマイページに表示。日程は買い手にも通知',
      handoff: '引き継ぎ時：担当者から連絡する目安をマイページに表示',
    },
  },
  // ── 個人売買の買う側 ─────────────────────
  {
    audience: 'c2c_buyer',
    label: '個人売買の買う側',
    kind: 'customer',
    aiTasks: [
      { key: 'vehicle_check', label: '車両の確認のお願い（受取確認の期限のご案内）' },
      { key: 'visit', label: '見学・引渡しの日時の調整' },
      { key: 'docs_guide', label: '名義変更・保険の書類のご案内' },
    ],
    handoffs: [
      { key: 'condition_mismatch', label: '状態が説明と違う（状態相違）', to: 'staff' },
      { key: 'refund', label: '返金・キャンセルの相談', to: 'staff' },
    ],
    script: [
      { step: '用件', say: '{車名}の受取確認の期限が{期限}です。' },
      { step: '確認', say: 'マイページの受取確認はお済みですか？状態に気になる点はありましたか？' },
      { step: '線引き', say: '（説明と違う点があると言われたら）大事なことなので、担当者からご連絡します。受取確認はまだ押さずにお待ちください。' },
    ],
    recordExtra: ['受取確認の状況', '気になる点の有無（内容の判定はしない）'],
    myPage: {
      status: [{ label: '受取確認の期限が近い', tone: 'alert' }, { label: 'AIから確認電話予定', tone: 'wait' }],
      nextCall: { when: `${D18} 12:00ごろ`, purpose: '受取確認の期限のご案内' },
      switchTo: [{ label: '担当者と話す', to: 'staff', note: '状態が違う・返金の相談はこちら' }],
    },
    notify: {
      before: '前日：LINE・メールで、AIから電話する日時と用件',
      after: '通話後：要約をマイページに表示',
      handoff: '状態相違の申し出は、受取確認の期限を止めて担当者へ（期限の扱いは担当者が決める）',
    },
  },
  // ── 掲載店 ─────────────────────────────
  {
    audience: 'listing',
    label: '掲載店',
    kind: 'business',
    aiTasks: [
      { key: 'inquiry_notice', label: '問い合わせが届いたお知らせ（返信のお願い）' },
      { key: 'billing_statement', label: '問い合わせ課金の明細ができたお知らせ（金額は読み上げない）' },
      { key: 'listing_expiry', label: '掲載の期限のお知らせ' },
      { key: 'stock_update', label: '在庫の更新のリマインド（売れた車の取り下げ・写真）' },
    ],
    handoffs: [
      { key: 'billing_dispute', label: '課金の判定への申立て', to: 'hq' },
      { key: 'unpaid', label: '未払い', to: 'hq' },
      { key: 'terminate', label: '解約・掲載の停止の相談', to: 'hq' },
    ],
    script: [
      { step: '用件', say: '{店名}様あてに、昨日から問い合わせが2件届いています。返信がまだのものがあります。' },
      { step: '明細', say: '今月の問い合わせの明細がマイページに出ています。金額はお電話では読み上げません。' },
      { step: '在庫', say: '掲載中の車で、30日以上更新のないものが3台あります。売れた車があれば取り下げをお願いします。' },
      { step: '線引き', say: '（課金の判定に納得できない・支払い・解約の話が出たら）本部担当者からご連絡します。' },
    ],
    recordExtra: ['返信予定の有無', '在庫の取り下げ予定（台数）'],
    myPage: {
      status: [{ label: '問い合わせ未返信2件', tone: 'alert' }, { label: 'AIから確認電話予定', tone: 'wait' }],
      nextCall: { when: `${D18} 10:00ごろ`, purpose: '未返信の問い合わせと在庫の更新' },
      switchTo: [{ label: '本部へ切り替え', to: 'hq', note: '課金の申立て・未払い・解約はこちら' }],
      recent: [{ when: `${D16} 10:05`, purpose: '問い合わせ課金の明細のお知らせ', result: '確認できた（明細を確認すると回答）', tone: 'done' }],
    },
    notify: {
      before: '前日：管理画面とメールで、AIから電話する日時と用件',
      after: '通話後：要約を管理画面に表示',
      handoff: '本部へ引き継ぎ：申立ての期限（受け取りから7日）は電話の日ではなく、申立ての受付日で数える',
    },
  },
  // ── 加盟店審査中 ─────────────────────────
  {
    audience: 'franchise_review',
    label: '加盟店審査中',
    kind: 'business',
    aiTasks: [
      { key: 'docs_missing', label: '書類の不足のご案内' },
      { key: 'kobutsu', label: '古物商許可証の確認（写しの提出と記載内容の聞き取り。照合は担当者）' },
      { key: 'company_info', label: '代表者・店舗情報の聞き取り（所在地・営業時間・連絡先）' },
      { key: 'progress', label: '審査の進み具合のご連絡（可否は伝えない）' },
      { key: 'training', label: '研修の日程の調整' },
      { key: 'materials', label: '資料の送付のご案内（法定開示書面・説明資料）' },
    ],
    handoffs: [
      { key: 'decision', label: '加盟の可否の最終判断', to: 'hq' },
      { key: 'terms_nego', label: '条件の交渉', to: 'hq' },
      { key: 'fee_explain', label: '保証金・月額など費用の説明', to: 'hq' },
      { key: 'reject_reason', label: '否決の理由', to: 'hq' },
      { key: 'complaint', label: 'クレーム', to: 'hq' },
      { key: 'withdraw', label: '申請の取り下げ・解約の相談', to: 'hq' },
      { key: 'ops_question', label: '営業の進め方・エリアの相談', to: 'sv' },
    ],
    script: [
      { step: '用件', say: '加盟店への切替の審査で、古物商許可証の写しがまだ届いていないようです。' },
      { step: '聞き取り', say: '許可証に書かれている公安委員会の名前と、許可番号を読み上げていただけますか？（照合は担当者がします）' },
      { step: '進捗', say: 'いまは書類の確認中です。結果は本部担当者からご連絡します。（可否・見込みは言わない）' },
      { step: '日程', say: '研修は{候補日1}・{候補日2}のどちらがご都合よいですか？' },
      { step: '資料', say: '契約前にお読みいただく資料をマイページに置きました。費用のご説明は本部担当者がします。' },
      { step: '線引き', say: '（費用・条件・結果の見込みを聞かれたら）その点は本部担当者からご説明します。' },
    ],
    recordExtra: ['許可証の記載（公安委員会名・許可番号）の聞き取り結果（照合前）', '代表者・店舗情報の変更点', '研修の希望日'],
    myPage: {
      status: [
        { label: '審査中', tone: 'wait' },
        { label: '不足書類1点', tone: 'todo' },
        { label: 'AIから確認電話予定', tone: 'wait' },
      ],
      nextCall: { when: `${D19} 11:00ごろ`, purpose: '古物商許可証の確認と研修日程の調整' },
      switchTo: [
        { label: 'SVへ相談', to: 'sv', note: '営業の進め方・エリアの相談' },
        { label: '本部へ切り替え', to: 'hq', note: '可否・条件・費用・取り下げはこちら' },
      ],
      recent: [{ when: `${D17} 16:20`, purpose: '代表者・店舗情報の聞き取り', result: '確認できた（営業時間の変更を記録）', tone: 'done' }],
    },
    notify: {
      before: '前日：メールとマイページで、AIから電話する日時と用件',
      after: '通話後：要約をマイページに表示。審査の担当者にも共有',
      handoff: '本部へ引き継ぎ：審査の結果・費用の説明は本部担当者が電話か面談で行う（AIは日程の調整まで）',
    },
  },
  // ── 加盟店 ─────────────────────────────
  {
    audience: 'franchise',
    label: '加盟店',
    kind: 'business',
    aiTasks: [
      { key: 'case_assign', label: '案件配分のお知らせ' },
      { key: 'case_accept', label: '対応できるかどうかの確認（受ける／受けない）' },
      { key: 'deadline', label: '引取・名義変更・書類の期限のリマインド' },
      { key: 'billing_statement', label: '問い合わせ課金・請求の明細のご案内（切替前の分を含む。金額は読み上げない）' },
      { key: 'training', label: '研修・資料のご案内' },
      { key: 'sv_meeting', label: 'SV面談の日程の調整' },
    ],
    handoffs: [
      { key: 'terms_nego', label: '条件の交渉', to: 'hq' },
      { key: 'fee_explain', label: '保証金・月額など費用の説明', to: 'hq' },
      { key: 'unpaid_final', label: '未払いの督促の最終対応', to: 'hq' },
      { key: 'complaint', label: 'クレーム', to: 'hq' },
      { key: 'terminate', label: '解約・掲載店に戻す相談', to: 'hq' },
      { key: 'ops_question', label: '案件の進め方・お客様対応の相談', to: 'sv' },
    ],
    script: [
      { step: '用件', say: '{エリア}の買取案件が1件、{店名}様に配分されました。受付の期限は{期限}です。' },
      { step: '確認', say: 'この案件に対応できますか？「受ける」「受けない」でお答えください。（理由は聞かない。迷う場合はSVへ）' },
      { step: '期限', say: '名義変更の期限が3日後の案件が1件あります。進み具合をマイページで更新してください。' },
      { step: '日程', say: 'SVとの面談は{候補日1}・{候補日2}のどちらがご都合よいですか？' },
      { step: '線引き', say: '（費用・条件・支払い・解約の話が出たら）本部担当者からご連絡します。' },
    ],
    recordExtra: ['配分案件を受けるかどうか（受けない場合は再配分へ）', '期限の案件の見込み日', 'SV面談の希望日'],
    myPage: {
      status: [
        { label: '配分案件の受付待ち1件', tone: 'alert' },
        { label: 'AIから確認電話予定', tone: 'wait' },
      ],
      nextCall: { when: `${D18} 9:30ごろ`, purpose: '名義変更の期限のリマインドとSV面談の日程' },
      switchTo: [
        { label: 'SVへ相談', to: 'sv', note: '案件の進め方・お客様対応' },
        { label: '本部へ切り替え', to: 'hq', note: '費用・条件・支払い・解約はこちら' },
      ],
      recent: [{ when: `${D17} 13:40`, purpose: '案件配分のお知らせ・対応可否', result: '受ける（マイページの受付に反映）', tone: 'done' }],
    },
    notify: {
      before: '急ぎの配分案件はその場で電話（前日予告なし・営業時間内のみ）。それ以外は前日に管理画面とメール',
      after: '通話後：「受ける／受けない」を案件に反映し、要約を管理画面に表示。担当SVにも共有',
      handoff: '本部・SVへ引き継ぎ：引き継ぎ先と連絡の目安を管理画面に表示',
    },
  },
  // ── SV ─────────────────────────────────
  {
    audience: 'sv',
    label: 'SV',
    kind: 'internal',
    aiTasks: [],
    handoffs: [],
    script: [
      { step: '毎朝のまとめ', say: '担当エリアで、止まっている案件2件・期限切れ1件・AIから引き継いだ相談1件があります。' },
      { step: 'すぐの知らせ', say: '{店名}が配分案件を2回続けて「受けない」と回答しました。面談の候補日を送りますか？' },
    ],
    recordExtra: ['AIが拾った理由（どの基準に当たったか）', 'SVが対応した日時と内容'],
    myPage: {
      status: [{ label: 'AIからの引き継ぎ1件', tone: 'alert' }],
      switchTo: [{ label: '本部へ上げる', to: 'hq', note: '費用・条件・未払い・解約' }],
      watch: [
        { label: '止まっている案件（同じ段階で3営業日・案）', count: '2件', tone: 'todo', to: 'sv' },
        { label: '期限切れ（引取・名義変更・書類）', count: '1件', tone: 'alert', to: 'sv' },
        { label: 'AI電話から引き継いだ相談', count: '1件', tone: 'alert', to: 'sv' },
        { label: '不在が続く店（AI電話2回不在）', count: '1店', tone: 'wait', to: 'sv' },
      ],
    },
    notify: {
      before: '毎朝：管理画面とメールで、AIが拾った要対応のまとめ',
      after: 'すぐ：期限切れ・AIからの引き継ぎは管理画面に出し、メールでも知らせる',
      handoff: '費用・条件・未払い・解約は、SVが判断せず本部へ上げる',
    },
  },
  // ── 本部 ─────────────────────────────────
  {
    audience: 'hq',
    label: '本部',
    kind: 'internal',
    aiTasks: [],
    handoffs: [],
    script: [
      { step: '毎朝のまとめ', say: '全体で、止まっている案件5件・期限切れ2件・未払い1店・月の上限に達した掲載店1店・AIから引き継いだ相談3件があります。' },
      { step: 'すぐの知らせ', say: '加盟店審査中の{店名}から、費用の説明を求められています（AIから引き継ぎ）。' },
    ],
    recordExtra: ['AIが拾った理由（どの基準に当たったか）', '本部担当者の対応・結論（AIの記録とは分けて残す）'],
    myPage: {
      status: [{ label: 'AIからの引き継ぎ3件', tone: 'alert' }, { label: 'AI電話の予定12件', tone: 'info' }],
      switchTo: [{ label: '担当者を割り当てる', to: 'hq' }],
      watch: [
        { label: '止まっている案件（同じ段階で3営業日・案）', count: '5件', tone: 'todo', to: 'hq' },
        { label: '期限切れ（引取・名義変更・書類・入金）', count: '2件', tone: 'alert', to: 'hq' },
        { label: '未払い（督促の最終対応は本部担当者）', count: '1店', tone: 'alert', to: 'hq' },
        { label: '月の上限に達した掲載店', count: '1店', tone: 'wait', to: 'hq' },
        { label: 'AI電話から引き継いだ相談（可否・費用・クレームなど）', count: '3件', tone: 'alert', to: 'hq' },
      ],
    },
    notify: {
      before: '毎朝：管理画面とメールで、AIが拾った要対応のまとめ',
      after: 'すぐ：未払い・クレーム・AIからの引き継ぎは管理画面とメール',
      handoff: '引き継ぎは担当者を割り当てた時点で、相手のマイページに「担当者からご連絡します」を出す',
    },
  },
];

export const aiCallFor = (audience: string) => AI_CALL_PATTERNS.find((p) => p.audience === audience) ?? null;

/** 見本の通話記録（点検の例。実在の取引ではない） */
export const SAMPLE_RECORDS: AiCallRecord[] = [
  {
    id: 'AIC-0001', audience: 'franchise_review', caseRef: '審査-見本-01', purpose: 'kobutsu',
    scheduledAt: '2026-12-19T11:00:00+09:00', calledAt: '2026-12-19T11:02:00+09:00',
    disclosed: true, consent: 'agreed', identity: 'confirmed', outcome: 'handoff',
    summary: '許可証の記載を聞き取り（照合前）。研修は第1候補で希望。費用の説明を求められた。',
    handoffTo: 'hq', handoffReason: '保証金・月額など費用の説明', nextAction: '本部担当者が2営業日以内（案）に連絡', recorded: true,
  },
  {
    id: 'AIC-0002', audience: 'kaitori', caseRef: '買取-見本-07', purpose: 'docs_missing',
    scheduledAt: '2026-12-18T17:00:00+09:00', calledAt: '2026-12-18T17:01:00+09:00',
    disclosed: true, consent: 'declined', identity: 'none', outcome: 'handoff',
    summary: '録音に同意されなかったため、用件を伝えずに終了。',
    handoffTo: 'staff', handoffReason: '録音・記録に同意されない', nextAction: '担当者が電話またはLINEで連絡', recorded: false,
  },
  {
    id: 'AIC-0003', audience: 'franchise', caseRef: '配分-見本-12', purpose: 'case_accept',
    scheduledAt: '2026-12-17T13:40:00+09:00', calledAt: '2026-12-17T13:40:00+09:00',
    disclosed: true, consent: 'agreed', identity: 'confirmed', outcome: 'completed',
    summary: '配分案件を受けると回答。受付に反映。', nextAction: 'なし', recorded: true,
  },
  {
    id: 'AIC-0004', audience: 'c2c_buyer', caseRef: '個人売買-見本-03', purpose: 'vehicle_check',
    scheduledAt: '2026-12-18T12:00:00+09:00',
    disclosed: false, consent: 'none', identity: 'none', outcome: 'no_answer',
    summary: '不在。留守番電話には中身を残さず。', nextAction: '夕方に1回だけ再架電（2回目）', recorded: false,
  },
];

/** 運営の画面に出すAI電話の状態（件数は見本） */
export const AI_CALL_STATE_LABEL = ['予定', '通話済み（要約あり）', '担当者へ引き継ぎ中', '不在（再架電予定）', 'AI電話を止めている'] as const;
