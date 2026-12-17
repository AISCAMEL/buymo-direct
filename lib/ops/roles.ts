// 立場ごとのマイページの見え方（モック用データ）。法務最終確認前の案。
// 方針：入口は1つ。最初の画面は「いま」と「次にやること」（最大3件）だけ。
// その下に、この立場で必要な大項目だけを並べ、タップで中身（枝分かれ）を開く。不要な項目は出さない。
// 表示している案件・金額・店舗・記事はすべて見本（実在の取引ではない）。
// 見本の日付の曜日は手で書かず、jpDay() で年月日から計算する（tests/ops-roles.test.ts で手書きの曜日を禁止）。

import { jpDay } from './sample-date';
import { C_POLICY } from './partner-model';

const CALL_DAY = jpDay('2026-12-19');
const DELIVERY_DAY = jpDay('2026-12-21');

export type Tone = 'todo' | 'wait' | 'done' | 'alert' | 'info';

export type SectionKey =
  | 'progress' | 'schedule' | 'docs' | 'title' | 'payment' | 'inquiry' | 'review' | 'accounting' | 'notify'
  // 立場に固有の大項目
  | 'cases' | 'listing' | 'screening' | 'exceptions' | 'billing' | 'switch' | 'area'
  | 'media_compare' | 'media_articles' | 'media_shops' | 'media_ranking' | 'media_areas';

export const SECTION_LABEL: Record<SectionKey, string> = {
  progress: '進捗',
  schedule: '予定（電話・引取・納車）',
  docs: '書類',
  title: '名義変更',
  payment: '入金・支払い',
  inquiry: '問い合わせ・連絡',
  review: '口コミ',
  accounting: '会計',
  notify: '通知の受け取り方',
  cases: '案件',
  listing: '出品・在庫',
  screening: '審査',
  exceptions: '要対応（例外）',
  billing: '請求',
  switch: '加盟店への切替',
  area: '担当エリアの店舗',
  media_compare: '全国比較メディア',
  media_articles: '記事',
  media_shops: '店舗情報',
  media_ranking: 'ランキング',
  media_areas: 'エリア・ジャンルページ',
};

/** 必ず検討する11項目（最初の画面＋次にやること＋9つの大項目）。隠すときは理由を書く。 */
export const CORE_KEYS: SectionKey[] = ['progress', 'schedule', 'docs', 'title', 'payment', 'inquiry', 'review', 'accounting', 'notify'];

export type Row = { k: string; v: string; tone?: Tone };
export type Section = {
  /** 閉じた状態で1行だけ見せる要約 */
  summary: string;
  badge?: { text: string; tone: Tone };
  rows?: Row[];
  /** タップで進む先（枝分かれ） */
  branches?: { label: string; note?: string }[];
  note?: string;
};

export type RoleView = {
  key: string;
  group: 'customer' | 'business' | 'operator';
  label: string;
  who: string;
  /** 最初に見る画面 */
  home: { eyebrow: string; headline: string; sub: string; stepNow: number; steps: string[] };
  next: { label: string; due?: string; tone: Tone }[];
  /** 表示する大項目（並び順もこの順） */
  sections: Partial<Record<SectionKey, Section>>;
  /** 出さない項目と理由 */
  hidden: Partial<Record<SectionKey, string>>;
  /** 料金の状態（事業者・運営だけ）。金額は出さない */
  billing?: { plan: string; state: string; tone: Tone; rows: Row[] };
  /** 連絡手段の出し方 */
  contact: 'customer' | 'business' | 'internal';
};

export const ROLE_GROUP_LABEL = { customer: 'お客様', business: '事業者', operator: 'BUYMO運営' } as const;

const NOTIFY_CUSTOMER: Section = {
  summary: 'LINE（登録時）とメール。大事なお知らせだけ',
  rows: [
    { k: 'すぐ届く', v: '段階が変わった時・書類の不足・入金した時' },
    { k: '前日に届く', v: '電話・引取・納車の予定' },
    { k: '届かない', v: '宣伝・お得情報（希望した場合だけ）' },
  ],
  branches: [{ label: '受け取り方を変える', note: 'LINE／メール／両方' }],
};

const ROLES_RAW: RoleView[] = [
  // ── お客様 ──────────────────────────────────────────────
  {
    key: 'kaitori',
    group: 'customer',
    label: '買取だけのお客様',
    who: 'BUYMOに車を売る方',
    contact: 'customer',
    home: {
      eyebrow: 'BUYMO買取｜軽ワゴン（見本）',
      headline: '書類の確認中です',
      sub: 'そろうと引取りの日程を決めます。お支払いは名義変更の確認後です。',
      stepNow: 2,
      steps: ['申込', '契約', '書類', '引取', '名義変更', 'お支払い', '完了'],
    },
    next: [
      { label: '印鑑登録証明書を撮影して送る', due: '12/20まで', tone: 'todo' },
      { label: '担当者からの電話', due: `${CALL_DAY} 14:00〜15:00`, tone: 'wait' },
    ],
    sections: {
      progress: { summary: '7段階中3段階目（書類）', rows: [{ k: '契約', v: '12/16 成立（電子契約・控えあり）', tone: 'done' }, { k: '書類', v: '5点中4点を確認', tone: 'todo' }, { k: '引取', v: '書類がそろってから日程を決めます', tone: 'wait' }], branches: [{ label: '契約書の控えを見る' }, { label: 'キャンセルの条件を見る' }] },
      schedule: { summary: '電話 12/19 14:00', rows: [{ k: '担当者からの電話', v: `${CALL_DAY} 14:00〜15:00` }, { k: '引取', v: '未定（書類がそろってから）' }], branches: [{ label: '日時を変えたい' }] },
      docs: { summary: '1点不足', badge: { text: '1点不足', tone: 'todo' }, rows: [{ k: '車検証', v: '確認済み', tone: 'done' }, { k: '自賠責保険証明書', v: '確認済み', tone: 'done' }, { k: '印鑑登録証明書', v: '未提出', tone: 'todo' }, { k: '譲渡証明書・委任状', v: '引取時に記入', tone: 'wait' }], branches: [{ label: '撮影して送る' }, { label: '郵送で送る' }] },
      title: { summary: '引取の後に手続きします', rows: [{ k: '手続き', v: 'まだ（引取の後）', tone: 'wait' }, { k: '完了の目安', v: '引取から15日以内' }] },
      payment: { summary: '名義変更の確認後にお振込み', rows: [{ k: 'お約束した金額', v: '見本の金額' }, { k: '手付金', v: 'なし（ご希望の場合は担当者に相談・上限は代金の半分）' }, { k: 'お振込み予定', v: '名義変更の確認から3営業日以内', tone: 'wait' }], branches: [{ label: 'お支払いが名義変更の後になる理由' }, { label: '振込先を確認する' }] },
      inquiry: { summary: '担当者とのやりとり（未読なし）', branches: [{ label: 'メッセージ' }, { label: 'LINEで相談' }, { label: '電話する' }] },
      review: { summary: '完了の翌日からお願いします', rows: [{ k: '状態', v: '取引の完了後に表示' }] },
      notify: NOTIFY_CUSTOMER,
    },
    hidden: { accounting: '個人のお客様には不要（入金の項目で足りる）' },
  },
  {
    key: 'c2c_seller',
    group: 'customer',
    label: '個人売買の売る側',
    who: '個人に売る個人（エスクロー利用）',
    contact: 'customer',
    home: {
      eyebrow: '個人売買｜コンパクトカー（見本）',
      headline: '買い手の受取確認を待っています',
      sub: '代金はBUYMOが預かっています。名義変更の後にお振込みします。',
      stepNow: 3,
      steps: ['合意', '代金の預かり', '引渡し', '受取確認', '名義変更', 'お振込み', '完了'],
    },
    next: [
      { label: '名義変更の書類（譲渡証明書・委任状）を送る', due: '12/22まで', tone: 'todo' },
    ],
    sections: {
      progress: { summary: '7段階中4段階目（受取確認待ち）', rows: [{ k: '代金の預かり', v: '入金を確認済み', tone: 'done' }, { k: '引渡し', v: '12/15 完了（写真あり）', tone: 'done' }, { k: '受取確認', v: '買い手の確認待ち（期限12/18）', tone: 'wait' }], branches: [{ label: '引渡しの記録を見る' }, { label: '困ったとき（申立て）' }] },
      schedule: { summary: '予定なし', rows: [{ k: '引渡し', v: '12/15 完了' }] },
      docs: { summary: '2点を送る', badge: { text: '2点', tone: 'todo' }, rows: [{ k: '譲渡証明書', v: '未提出', tone: 'todo' }, { k: '委任状', v: '未提出', tone: 'todo' }, { k: '印鑑登録証明書', v: '確認済み', tone: 'done' }], branches: [{ label: '撮影して送る' }, { label: '書き方の見本' }] },
      title: { summary: '書類がそろったら手続き', rows: [{ k: '期限', v: '引渡しから15日（12/30）' }, { k: '担当', v: 'BUYMO代行' }] },
      payment: { summary: '名義変更の後にお振込み', rows: [{ k: '受け取る額', v: '代金 − エスクロー手数料（見本）' }, { k: 'お振込み予定', v: '名義変更の確認後' , tone: 'wait' }] },
      inquiry: { summary: '買い手とのチャット', branches: [{ label: '買い手とのチャット' }, { label: '担当者に相談' }] },
      review: { summary: '完了後に買い手を評価', rows: [{ k: '状態', v: '取引の完了後に表示' }] },
      notify: NOTIFY_CUSTOMER,
    },
    hidden: { accounting: '個人には不要' },
  },
  {
    key: 'c2c_buyer',
    group: 'customer',
    label: '個人売買の買う側',
    who: '個人から買う個人（エスクロー利用）',
    contact: 'customer',
    home: {
      eyebrow: '個人売買｜コンパクトカー（見本）',
      headline: '車を受け取ったら、受取確認をしてください',
      sub: '確認の期限は12/18です。状態が説明と違う場合は、期限内にお知らせください。',
      stepNow: 3,
      steps: ['合意', 'お支払い', '受取', '受取確認', '名義変更', '完了'],
    },
    next: [
      { label: '受取確認をする（状態をチェック）', due: '12/18まで', tone: 'alert' },
    ],
    sections: {
      progress: { summary: '6段階中4段階目（受取確認）', rows: [{ k: 'お支払い', v: 'BUYMOが預かり中', tone: 'done' }, { k: '受取', v: '12/15', tone: 'done' }, { k: '受取確認', v: '期限12/18', tone: 'alert' }], branches: [{ label: '受取確認をする' }, { label: '説明と違う（申立て）' }] },
      schedule: { summary: '予定なし（受取済み）' },
      docs: { summary: '車庫証明（普通車のみ）', rows: [{ k: '車庫証明', v: '提出済み', tone: 'done' }, { k: '住民票', v: '確認済み', tone: 'done' }] },
      title: { summary: '受取確認の後に手続き', rows: [{ k: '新しい車検証', v: '名義変更の後に郵送' }] },
      payment: { summary: 'お支払い済み（預かり中）', rows: [{ k: 'お支払い', v: '済み（BUYMOが預かり、受取確認と名義変更の後に売り手へ）', tone: 'done' }], branches: [{ label: '領収書を見る' }] },
      inquiry: { summary: '売り手とのチャット', branches: [{ label: '売り手とのチャット' }, { label: '担当者に相談' }] },
      review: { summary: '完了後に売り手を評価' },
      notify: NOTIFY_CUSTOMER,
    },
    hidden: { accounting: '個人には不要' },
  },
  {
    key: 'direct_seller',
    group: 'customer',
    label: 'Direct出品者',
    who: 'BUYMO Directに出品している方（買取保証つきを含む）',
    contact: 'customer',
    home: {
      eyebrow: 'BUYMO Direct｜ミニバン（見本）',
      headline: '出品中です（保証期限まであと12日）',
      sub: '期限までに売れなければ、保証額でBUYMOが買い取ります。',
      stepNow: 1,
      steps: ['出品', '問い合わせ・商談', '成約', '引渡し', '名義変更', 'お振込み'],
    },
    next: [
      { label: '写真が2枚足りません（内装・メーター）', tone: 'todo' },
      { label: '値下げの提案を見る', tone: 'info' },
    ],
    sections: {
      listing: { summary: '出品中・写真2枚不足', badge: { text: '写真不足', tone: 'todo' }, rows: [{ k: '閲覧', v: '見本の推移' }, { k: '問い合わせ', v: '見本の件数' }, { k: '保証', v: '期限まで12日' }], branches: [{ label: '写真を追加' }, { label: '価格を変える（相場からの目安つき）' }, { label: '買取に切り替える' }] },
      progress: { summary: '出品中', rows: [{ k: '出品', v: '12/05から', tone: 'done' }, { k: '商談', v: '1件（見本）', tone: 'wait' }] },
      inquiry: { summary: '未読1件', badge: { text: '未読1', tone: 'todo' }, branches: [{ label: '購入希望者とのチャット' }, { label: '業者からの購入希望を比べる' }] },
      schedule: { summary: '予定なし' },
      docs: { summary: '成約したら案内', rows: [{ k: '状態', v: '成約後に必要書類を表示' }] },
      title: { summary: '成約後に表示' },
      payment: { summary: '成約後に表示', rows: [{ k: '受け取り', v: '名義変更の後（エスクロー）' }] },
      review: { summary: '完了後に表示' },
      notify: { ...NOTIFY_CUSTOMER, rows: [...(NOTIFY_CUSTOMER.rows ?? []), { k: '週1回', v: '閲覧・問い合わせのまとめ（希望した場合）' }] },
    },
    hidden: { accounting: '個人には不要' },
  },
  {
    key: 'direct_buyer',
    group: 'customer',
    label: 'Direct購入者',
    who: 'BUYMO Directで買う方（販売店・加盟店・個人から）',
    contact: 'customer',
    home: {
      eyebrow: 'BUYMO Direct｜SUV（見本）',
      headline: '納車の日程が決まりました',
      sub: `${DELIVERY_DAY}にお届けします。前日に陸送業者から電話があります。`,
      stepNow: 3,
      steps: ['問い合わせ', '契約', 'お支払い', '納車', '受取確認', '名義変更', '完了'],
    },
    next: [
      { label: '納車の日時を確認', due: `${DELIVERY_DAY} 10:00〜12:00`, tone: 'wait' },
      { label: '任意保険の切替を済ませる', due: '納車まで', tone: 'todo' },
    ],
    sections: {
      progress: { summary: '7段階中4段階目（納車待ち）', rows: [{ k: '売主', v: '販売店（見本）' }, { k: 'お支払い', v: '済み', tone: 'done' }, { k: '納車', v: '12/21', tone: 'wait' }] },
      schedule: { summary: '納車 12/21 10:00', rows: [{ k: '納車', v: `${DELIVERY_DAY} 10:00〜12:00` }, { k: '前日', v: '陸送業者から電話' }], branches: [{ label: '日時を変えたい' }] },
      docs: { summary: 'そろっています', rows: [{ k: '車庫証明', v: '確認済み', tone: 'done' }] },
      title: { summary: '納車の後に手続き', rows: [{ k: '担当', v: '売主（販売店）' }, { k: '期限', v: '納車から15日' }] },
      payment: { summary: 'お支払い済み', rows: [{ k: '支払総額', v: '見本の金額', tone: 'done' }], branches: [{ label: '領収書・注文書を見る' }] },
      inquiry: { summary: '販売店とのチャット', branches: [{ label: '販売店とのチャット' }, { label: 'BUYMO担当者に相談' }] },
      review: { summary: '完了後に販売店を評価', note: 'お店のページに載ります（取引確認済みの印つき）。' },
      notify: NOTIFY_CUSTOMER,
    },
    hidden: { accounting: '個人には不要' },
  },
  // ── 事業者 ──────────────────────────────────────────────
  {
    key: 'franchise',
    group: 'business',
    label: '加盟店側',
    who: 'BUYMOの看板で買取・販売を行う加盟店（掲載店から切替済み）',
    contact: 'business',
    billing: { plan: 'BUYMO加盟店', state: '営業中', tone: 'done', rows: [{ k: '料金の方針', v: `${C_POLICY.name}：切替契約の時点から固定費（額は未確定）` }, { k: '切替契約', v: '成立済み（電子契約の控えあり）' }, { k: '問い合わせごとの料金', v: '営業開始日で終了' }, { k: '月額・配分案件の手数料', v: '設ける場合のみ（額は請求書の中だけ・未確定）' }, { k: '担当SV', v: '見本SV（エリア：見本）' }] },
    home: {
      eyebrow: '加盟店｜見本店',
      headline: '今日の対応：電話2件・引取1件',
      sub: '配分された案件は2時間以内に受付してください。',
      stepNow: 0,
      steps: [],
    },
    next: [
      { label: '新しい配分案件を受付', due: '残り1時間20分', tone: 'alert' },
      { label: '書類不足の案件に連絡', tone: 'todo' },
      { label: '名義変更の期限が近い案件', due: '3日後', tone: 'alert' },
    ],
    sections: {
      cases: { summary: '対応中6件（新規1）', badge: { text: '新規1', tone: 'alert' }, rows: [{ k: '受付待ち', v: '1件', tone: 'alert' }, { k: '書類待ち', v: '2件', tone: 'todo' }, { k: '名義変更中', v: '2件', tone: 'wait' }, { k: '入金待ち', v: '1件', tone: 'wait' }], branches: [{ label: '案件の一覧' }, { label: '段階で絞り込む' }] },
      schedule: { summary: '今日3件・明日2件', rows: [{ k: '今日 11:00', v: '電話（買取の確認）' }, { k: '今日 14:00', v: '引取（見本）' }, { k: '今日 16:00', v: '電話（査定の説明）' }], branches: [{ label: 'カレンダー' }] },
      docs: { summary: '不足2件', badge: { text: '2件', tone: 'todo' }, branches: [{ label: '不足の一覧' }, { label: 'お客様にリマインドを送る' }] },
      title: { summary: '手続き中2件（1件は期限3日前）', badge: { text: '期限近い', tone: 'alert' }, branches: [{ label: '名義変更の一覧' }] },
      payment: { summary: 'お客様への支払い予定1件', rows: [{ k: '支払い予定', v: '12/20（見本）' }], branches: [{ label: '支払いの一覧' }] },
      inquiry: { summary: '未読3件', branches: [{ label: 'お客様とのチャット' }, { label: '運営への問い合わせ' }] },
      review: { summary: '依頼できる取引2件', branches: [{ label: '口コミを依頼する' }, { label: '届いた口コミに返信' }] },
      accounting: { summary: '今月の売上・粗利（見本）', branches: [{ label: '車両ごとの損益' }, { label: '月次・年次' }, { label: 'CSVを出す' }] },
      billing: { summary: 'BUYMOへのお支払い（明細）', note: '加盟店の費用は未確定のため、金額は表示しません。', branches: [{ label: '請求書・明細' }, { label: '掲載店に戻す（ダウングレード）', note: '30日前に申出・月末で終了' }] },
      notify: { summary: 'メール＋管理画面＋（希望で）LINE', rows: [{ k: 'すぐ届く', v: '新しい配分案件・期限の3日前・入金' }, { k: '毎朝', v: '今日の予定のまとめ' }] },
    },
    hidden: { progress: '「案件」に段階ごとの件数をまとめる（項目を増やさない）' },
  },
  {
    key: 'listing',
    group: 'business',
    label: '掲載店側（無料登録店）',
    who: '無料登録し、審査後に在庫を掲載している販売店・買取店',
    contact: 'business',
    billing: { plan: '掲載店（無料登録）', state: '問い合わせごとの料金・同意済み', tone: 'info', rows: [{ k: '料金の方針', v: `${C_POLICY.name}：掲載店の段階に固定費はありません` }, { k: '掲載', v: '無料' }, { k: '今月の課金対象', v: '見本の件数（上限まであと◯件）' }, { k: '単価', v: '明細の中だけに表示' }, { k: 'お客様への課金', v: 'なし' }] },
    home: {
      eyebrow: '掲載店｜見本店',
      headline: '新しい問い合わせが2件あります',
      sub: '1営業日以内に、お客様へ最初の連絡をしてください。',
      stepNow: 0,
      steps: [],
    },
    next: [
      { label: '問い合わせに返信', due: '今日中', tone: 'alert' },
      { label: '写真が少ない在庫が3台', tone: 'todo' },
    ],
    sections: {
      inquiry: { summary: '新規2件・対応中4件', badge: { text: '新規2', tone: 'alert' }, rows: [{ k: '課金の判定', v: '有効／重複（課金なし）／無効（課金なし）' }, { k: '申立て', v: '受け取りから7日以内' }], branches: [{ label: '問い合わせの一覧' }, { label: '判定に申立てる' }] },
      listing: { summary: '掲載中12台・写真不足3台', badge: { text: '写真不足3', tone: 'todo' }, branches: [{ label: '在庫を追加' }, { label: 'CSVで一括登録' }, { label: '閲覧・問い合わせの推移' }] },
      progress: { summary: '商談中3件・納車待ち1件', branches: [{ label: '商談の一覧' }] },
      schedule: { summary: '来店1件・納車1件', rows: [{ k: '12/19 15:00', v: '来店（見本）' }, { k: '12/21 10:00', v: '納車（見本）' }] },
      title: { summary: '手続き中1件', note: '売主として掲載店が手続きし、進み具合を更新します。', branches: [{ label: '名義変更の一覧' }] },
      review: { summary: '依頼できる取引1件', branches: [{ label: '口コミを依頼する' }, { label: '届いた口コミに返信' }] },
      billing: { summary: '今月の問い合わせ（課金対象）の明細', note: '料金は問い合わせごとの成果課金。単価は審査後に個別にご案内（ここには表示しない）。', branches: [{ label: '明細を見る' }, { label: '請求書' }] },
      switch: { summary: '任意。申請だけでは費用はかかりません', rows: [{ k: '条件', v: '古物商許可・未払いなし・対応中の苦情なし・事前説明の確認' }, { k: '費用が発生する時点', v: '切替契約の成立時（加盟店の費用は未確定）' }, { k: '問い合わせごとの料金', v: '営業開始の日に止まる' }], branches: [{ label: '加盟店でできること（比べる）' }, { label: '切替を申請する' }] },
      notify: { summary: 'メール＋管理画面＋（希望で）LINE', rows: [{ k: 'すぐ届く', v: '新しい問い合わせ・上限に近づいたとき' }, { k: '毎月', v: '請求書' }] },
    },
    hidden: {
      docs: '売主は掲載店。お客様の書類は掲載店が自社で管理（BUYMOでは扱わない）',
      payment: '代金は掲載店が直接受け取る（エスクローを使う場合だけ表示）',
      accounting: '掲載店の会計は自社の仕組み。BUYMOの請求は「請求」で見る',
    },
  },
  {
    key: 'franchise_review',
    group: 'business',
    label: '加盟店審査中',
    who: '掲載店から加盟店への切替を申請し、審査を受けている店舗',
    contact: 'business',
    billing: { plan: '掲載店（切替の審査中）', state: '固定費はまだかかりません', tone: 'wait', rows: [{ k: '料金の方針', v: `${C_POLICY.name}：固定費は切替契約の成立時から（額は未確定）` }, { k: 'いまの料金', v: '掲載店のまま（問い合わせごとの成果課金）' }, { k: '費用の説明', v: '本部担当者が契約前にご説明します（AI電話では扱いません）' }] },
    home: {
      eyebrow: '加盟店への切替｜見本店',
      headline: '加盟店の審査中です（書類1点不足）',
      sub: '書類の確認・日程の調整はAI（自動音声）からお電話することがあります。可否・費用・条件は本部担当者がご連絡します。',
      stepNow: 2,
      steps: ['切替の申請', '書類', '審査', '事前説明・資料', '切替契約', '研修', '営業開始'],
    },
    next: [
      { label: '古物商許可証の写しを送る', tone: 'todo' },
      { label: 'AIから確認電話（許可証の確認・研修日程）', due: `${CALL_DAY} 11:00ごろ`, tone: 'wait' },
      { label: '事前説明の資料を読む', tone: 'info' },
    ],
    sections: {
      screening: { summary: '審査中（書類の確認）', badge: { text: '審査中', tone: 'wait' }, rows: [{ k: '切替の申請', v: '受付済み', tone: 'done' }, { k: '書類', v: '5点中4点を確認', tone: 'todo' }, { k: '審査', v: '確認中（結果は本部担当者から）', tone: 'wait' }, { k: '事前説明', v: '審査の後（本部担当者）', tone: 'wait' }], branches: [{ label: '審査の流れを見る' }, { label: '申請を取り下げたい', note: '本部担当者へ' }] },
      docs: { summary: '不足書類1点', badge: { text: '不足書類1', tone: 'todo' }, rows: [{ k: '古物商許可証の写し', v: '未提出', tone: 'todo' }, { k: '代表者の本人確認書類', v: '確認済み', tone: 'done' }, { k: '店舗の写真・所在地', v: '確認済み', tone: 'done' }, { k: '登記事項証明書（法人の場合）', v: '確認済み', tone: 'done' }], branches: [{ label: '撮影して送る' }, { label: '郵送で送る' }] },
      schedule: { summary: `AI電話 12/19 11:00ごろ・研修は調整中`, rows: [{ k: 'AIからの確認電話', v: `${CALL_DAY} 11:00ごろ` }, { k: '研修', v: '候補日から選択（AI電話でも調整できます）', tone: 'wait' }], branches: [{ label: '日時を変えたい' }] },
      inquiry: { summary: '本部担当者・SVとのやりとり', branches: [{ label: 'SVへ相談', note: '営業の進め方・エリア' }, { label: '本部へ切り替え', note: '可否・条件・費用・取り下げ' }] },
      notify: { summary: 'メール＋管理画面', rows: [{ k: '前日', v: 'AIから電話する日時と用件' }, { k: '通話後', v: '要約をマイページに表示' }, { k: '結果', v: '審査の結果は本部担当者から' }] },
    },
    hidden: {
      title: '審査中は加盟店としての取引がない（掲載店の取引は掲載店の画面で見る）',
      payment: '審査中は加盟店としての取引がない',
      review: '営業開始後に表示',
      accounting: '営業開始後に表示',
      progress: '「審査」に段階をまとめる',
    },
  },
  {
    key: 'registered',
    group: 'business',
    label: '無料登録店（審査中）',
    who: '無料登録したばかりの販売店・買取店',
    contact: 'business',
    billing: { plan: '無料登録', state: '料金はまだかかりません', tone: 'wait', rows: [{ k: '料金の方針', v: `${C_POLICY.name}：料金がかかるのは、料金表に同意して掲載を始めた後の問い合わせから` }, { k: '審査', v: '担当者が確認中' }, { k: '料金', v: '掲載を始める前に、料金表を確認して同意していただきます' }] },
    home: {
      eyebrow: '無料登録｜見本店',
      headline: '審査中です',
      sub: '追加の資料をお願いする場合は、担当者からご連絡します。',
      stepNow: 1,
      steps: ['無料登録', '審査', '料金の確認・同意', '掲載開始'],
    },
    next: [
      { label: '古物商許可証の写しを送る', tone: 'todo' },
      { label: '担当者からの電話', due: `${CALL_DAY} 11:00`, tone: 'wait' },
    ],
    sections: {
      progress: { summary: '4段階中2段階目（審査）', rows: [{ k: '無料登録', v: '12/16', tone: 'done' }, { k: '審査', v: '確認中', tone: 'wait' }, { k: '料金の確認・同意', v: '審査の後', tone: 'wait' }] },
      docs: { summary: '1点不足', badge: { text: '1点不足', tone: 'todo' }, rows: [{ k: '古物商許可証', v: '未提出', tone: 'todo' }, { k: '店舗の写真', v: '確認済み', tone: 'done' }], branches: [{ label: '撮影して送る' }] },
      schedule: { summary: '電話 12/19 11:00', rows: [{ k: '担当者からの電話', v: `${CALL_DAY} 11:00` }] },
      inquiry: { summary: '担当者とのやりとり', branches: [{ label: 'メッセージ' }] },
      notify: { summary: 'メール（審査の結果・追加資料のお願い）' },
    },
    hidden: {
      title: '審査中は取引がない',
      payment: '審査中は取引がない',
      review: '掲載の開始後に表示',
      accounting: '審査中は不要',
    },
  },
  {
    key: 'sv',
    group: 'operator',
    label: 'SV（担当エリア）',
    who: '運営スタッフのSV、またはSVを受託した加盟店',
    contact: 'internal',
    billing: { plan: '担当エリアの店舗', state: '要フォロー2店', tone: 'todo', rows: [{ k: '料金の方針', v: `${C_POLICY.name}：無料登録・掲載店に固定費なし／加盟店は切替から` }, { k: '加盟店', v: '見本の店舗数' }, { k: '掲載店', v: '見本の店舗数' }, { k: '切替の相談', v: '1店' }, { k: 'SVの報酬（受託の場合）', v: '業務委託の明細で確認（額は未確定）' }] },
    home: {
      eyebrow: 'SV｜担当エリア（見本）',
      headline: '止まっている案件2件・研修予定1件',
      sub: '配分は決めません。案件の確認と店舗の支援をします。',
      stepNow: 0,
      steps: [],
    },
    next: [
      { label: '名義変更が止まっている案件を加盟店に確認', due: '期限まで3日', tone: 'alert' },
      { label: '新しい加盟店の研修（同行）', due: '12/20', tone: 'todo' },
      { label: 'チャットの一次対応（配分前）', tone: 'todo' },
    ],
    sections: {
      area: { summary: '加盟店・掲載店の一覧と区分', branches: [{ label: '店舗ごとの状態' }, { label: '切替の相談中の掲載店' }] },
      cases: { summary: '担当エリアの案件（止まっている順）', badge: { text: '止まり2', tone: 'alert' }, branches: [{ label: '期限が近い案件' }, { label: '書類が止まっている案件' }] },
      schedule: { summary: '研修・同行の予定', rows: [{ k: '12/20', v: '研修（見本店）' }], branches: [{ label: 'カレンダー' }] },
      inquiry: { summary: 'お客様のチャット（一次対応）', note: 'お客様には課金しません。加盟店が受付したときの扱いはチャット課金のルールどおり。', branches: [{ label: '未対応のチャット' }, { label: '加盟店に渡す' }] },
      review: { summary: '担当エリアの口コミ（返信の支援）', branches: [{ label: '低い評価の口コミ' }] },
      billing: { summary: '課金の対象になる支援・ならない支援', rows: [{ k: '案件確認・契約内の研修', v: '加盟店の費用に含む' }, { k: '追加の出張研修', v: '任意・有料（事前同意）' }, { k: '苦情の一次対応', v: '課金しない' }], branches: [{ label: '有料支援の見積りを作る' }, { label: 'SV報酬の明細（受託の場合）' }] },
      notify: { summary: '管理画面＋メール', rows: [{ k: 'すぐ届く', v: '担当エリアの期限切れ・苦情' }, { k: '毎朝', v: '担当エリアのまとめ' }] },
    },
    hidden: {
      progress: '「案件」に止まっている順でまとめる',
      docs: '書類の確認は運営の担当。SVは「案件」から状態だけ見る',
      title: '「案件」から状態だけ見る',
      payment: 'お客様の入金・支払いは扱わない',
      accounting: '店舗の会計は見ない（必要な数字は店舗から共有）',
    },
  },
  // ── BUYMO運営 ──────────────────────────────────────────
  {
    key: 'hq',
    group: 'operator',
    label: '本部側（BUYMO運営）',
    who: 'BUYMO運営スタッフ（査定・書類・名義変更・経理）',
    contact: 'internal',
    billing: { plan: '事業者の料金の状態', state: '要対応3件', tone: 'alert', rows: [{ k: '料金の方針', v: `${C_POLICY.name}` }, { k: '未払い', v: '1店', tone: 'alert' }, { k: '上限に達した掲載店', v: '1店', tone: 'todo' }, { k: '加盟店への切替申請', v: '1店（事前説明待ち）', tone: 'todo' }] },
    home: {
      eyebrow: 'BUYMO運営｜今日',
      headline: '要対応7件（期限切れ1件）',
      sub: '期限・止まっている案件から順に表示しています。',
      stepNow: 0,
      steps: [],
    },
    next: [
      { label: '入金期限を過ぎた取引（Direct）', due: '1日超過', tone: 'alert' },
      { label: '申告相違の回答待ち', due: '残り1営業日', tone: 'alert' },
      { label: '掲載店の申込の審査', tone: 'todo' },
    ],
    sections: {
      exceptions: { summary: '7件（期限切れ1）', badge: { text: '期限切れ1', tone: 'alert' }, rows: [{ k: '入金の遅れ', v: '1件', tone: 'alert' }, { k: '申告相違', v: '1件', tone: 'alert' }, { k: '書類不備', v: '3件', tone: 'todo' }, { k: '名義変更の遅れ', v: '1件', tone: 'todo' }, { k: '申立て（掲載店の問い合わせ）', v: '1件', tone: 'todo' }], branches: [{ label: '種類ごとの一覧' }, { label: '担当者を割り当てる' }] },
      cases: { summary: '買取・Direct・個人売買の全案件（段階ごとの件数）', branches: [{ label: '止まっている案件（7日以上）' }, { label: '買取' }, { label: 'Direct' }, { label: '個人売買（エスクロー）' }, { label: '加盟店への配分' }] },
      screening: { summary: '審査待ち：無料登録2・切替申請1・出品3', branches: [{ label: '無料登録の審査' }, { label: '加盟店への切替申請（事前説明・電子契約）' }, { label: '出品の確認' }] },
      schedule: { summary: '今日の電話・引取・納車', branches: [{ label: '全体のカレンダー' }, { label: '担当者ごと' }] },
      docs: { summary: '確認待ち5件', branches: [{ label: '書類の確認' }, { label: '古物台帳' }, { label: '本人確認の記録' }] },
      title: { summary: '手続き中9件（期限近い2）', branches: [{ label: '名義変更の一覧' }] },
      payment: { summary: '支払い予定4件・預かり中6件', branches: [{ label: 'お客様への支払い' }, { label: 'エスクローの預かり' }, { label: '振込の控え' }] },
      billing: { summary: '加盟店・掲載店への請求', branches: [{ label: '掲載店（問い合わせの明細）' }, { label: '加盟店' }, { label: '未払い・督促' }] },
      inquiry: { summary: 'お客様・事業者からの連絡', branches: [{ label: '未対応' }, { label: 'LINE' }] },
      review: { summary: '掲載前の確認2件', branches: [{ label: '口コミの確認（規約違反のみ非表示）' }, { label: '削除の記録' }] },
      accounting: { summary: '月次・年次・CSV', branches: [{ label: '車両ごとの損益' }, { label: '未入金・未払い' }, { label: '在庫日数' }, { label: 'CSVを出す' }] },
      notify: { summary: '管理画面＋メール（担当分）', rows: [{ k: 'すぐ届く', v: '期限切れ・申立て・申告相違' }, { k: '毎朝', v: '要対応のまとめ' }] },
    },
    hidden: { progress: '「案件」に段階ごとの件数と止まっている案件をまとめる（項目を増やさない）' },
  },
  {
    key: 'media',
    group: 'operator',
    label: 'メディア管理',
    who: '全国比較メディアの編集・管理（BUYMO運営）',
    contact: 'internal',
    home: {
      eyebrow: 'メディア管理',
      headline: '公開待ち：記事2本・店舗情報の更新3件',
      sub: '公開前に、PR表示・根拠・個人情報を確認してください。',
      stepNow: 0,
      steps: [],
    },
    next: [
      { label: '記事2本の公開前チェック', tone: 'todo' },
      { label: '口コミの確認（掲載前）', tone: 'todo' },
      { label: 'ランキングの基準の見直し', due: '月1回', tone: 'info' },
    ],
    sections: {
      media_compare: { summary: '比較ページ：公開中（Previewのみ）', rows: [{ k: '表示', v: 'BUYMO運営・PR表示あり' }, { k: '禁止', v: '根拠のない「No.1」「最高値」・作った口コミ' }], branches: [{ label: '比較の項目を編集' }, { label: '表示の確認' }] },
      media_articles: { summary: '下書き3・公開待ち2', badge: { text: '公開待ち2', tone: 'todo' }, branches: [{ label: '記事の一覧' }, { label: '新しい記事' }, { label: 'OGP画像' }] },
      media_shops: { summary: '更新申請3件', branches: [{ label: '店舗情報の確認' }, { label: '掲載店・加盟店の区分（混ぜない）' }] },
      review: { summary: '掲載前の確認2件', note: '星の数では選ばない。非表示は規約違反のときだけ、理由を記録。', branches: [{ label: '口コミの確認' }, { label: 'Googleの口コミへの誘導（プレイスIDの設定）' }] },
      media_ranking: { summary: '基準を公開して並べる', rows: [{ k: '並べ方', v: '公開した基準（例：対応エリア・書類の対応）だけで並べる' }, { k: 'PR枠', v: '「PR」と表示し、ランキングとは分ける' }], branches: [{ label: '基準を編集' }, { label: '並び順を確認' }] },
      media_areas: { summary: 'エリア・ジャンル：下書き3', branches: [{ label: 'エリアのページ' }, { label: 'ジャンルのページ（軽・ミニバン・事故車など）' }] },
      inquiry: { summary: 'メディア経由の問い合わせ（件数のみ）', branches: [{ label: '経路ごとの件数' }] },
      notify: { summary: '管理画面＋メール', rows: [{ k: 'すぐ届く', v: '店舗情報の更新申請・口コミの報告' }] },
      progress: { summary: '公開のワークフロー', rows: [{ k: '流れ', v: '下書き → 確認（PR表示・根拠・個人情報）→ 公開予約 → 公開' }] },
    },
    hidden: {
      schedule: 'メディアの管理に電話・引取の予定はない（公開予約は進捗で見る）',
      docs: '取引の書類は扱わない（店舗の許可番号の確認は店舗情報で見る）',
      title: '取引を扱わない',
      payment: '取引を扱わない',
      accounting: '取引を扱わない（広告の売上を扱う場合は別途）',
    },
  },
];

/** 並び順：お客様 → 事業者（無料登録 → 掲載店 → 加盟店審査中 → 加盟店）→ 運営（SV → 本部 → メディア） */
const ORDER = ['kaitori', 'c2c_seller', 'c2c_buyer', 'direct_seller', 'direct_buyer', 'registered', 'listing', 'franchise_review', 'franchise', 'sv', 'hq', 'media'];
export const ROLES: RoleView[] = ORDER.map((k) => ROLES_RAW.find((r) => r.key === k)!);

export const roleByKey = (k: string) => ROLES.find((r) => r.key === k) ?? null;

/** 表示する大項目の数（凝縮できているかの目安：12以下） */
export const visibleCount = (r: RoleView) => Object.keys(r.sections).length;
