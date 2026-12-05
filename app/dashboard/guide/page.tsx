import type { Metadata } from 'next';
import { GuideView, type GuideGroup, type GuideFlow, type GuideFaq } from '@/components/GuideView';

export const metadata: Metadata = { title: 'マイページの使い方', robots: { index: false } };

const FLOWS: GuideFlow[] = [
  { title: '車を売る（買取査定）', steps: [
    { t: '無料で査定', d: '車種・年式・走行距離を入れると、AIのおおよその金額がすぐ出ます。', href: '/listings/valuation' },
    { t: '結果を見る', d: 'プロの査定結果は「査定・買取」に届きます。LINEでログインしていればLINEにも届きます。', href: '/dashboard/appraisal' },
    { t: '契約・書類', d: '金額に納得したら契約。書類の準備は「やること」に順番に出ます。', href: '/dashboard' },
    { t: '引き取り・入金', d: '車と書類の確認がすんだら、指定の口座にお振り込みします。' },
  ] },
  { title: '車を売る（個人売買に出品）', steps: [
    { t: '出品する', d: '写真と情報を入れるだけ。AIが内容を点検して、直すところを教えます。', href: '/sell' },
    { t: 'メッセージ・オファーに返事', d: '買いたい人からの質問や値段の提案に答えます。', href: '/messages' },
    { t: 'エスクローで取引', d: '代金はBUYMOがいったんお預かり。次にやることは「やること」に出ます。', href: '/dashboard' },
    { t: '名義変更・入金', d: '名義変更がすんだら、代金があなたに支払われます。' },
  ] },
  { title: '車を買う', steps: [
    { t: '車を探す', d: '気になる車はお気に入りに。条件を保存すると、新しい車が出たときにお知らせします。', href: '/listings' },
    { t: '出品者に相談', d: '「出品者にメッセージを送る」で質問。現車確認や試乗の相談もできます。', href: '/messages' },
    { t: 'エスクローで支払い', d: '代金はBUYMOがいったんお預かり。車が届く前に売主へ渡ることはありません。', href: '/escrow' },
    { t: '受け取り・完了', d: '名義変更の完了を確認して、取引が終わります。' },
  ] },
  { title: 'はじめにやっておくと安心', steps: [
    { t: 'プロフィールを入れる', d: '名前・地域を入れると、相手に安心してもらえます。', href: '/dashboard/profile' },
    { t: '本人確認', d: '取引の前に本人確認をすませておくと、スムーズに進みます。', href: '/dashboard/kyc' },
    { t: '電話番号の確認', d: '大事な連絡が届くように、電話番号を確認しておきます。', href: '/dashboard/phone' },
    { t: 'お知らせの設定', d: 'メールやLINEのお知らせを受け取るかを選べます。', href: '/dashboard/settings' },
  ] },
];

const GROUPS: GuideGroup[] = [
  { title: 'ホーム', items: [
    { href: '/dashboard', label: 'やること', text: 'いま対応が必要なことが、大事な順に並びます。まずここを見てください。' },
  ] },
  { title: '売る', items: [
    { href: '/dashboard/listings', label: '出品中の車', text: '出品した車の一覧。編集・公開・取り下げ、AIの点検結果もここで。' },
    { href: '/dashboard/stats', label: '出品の反響', text: '見られた回数やお気に入りの数を確認できます。' },
    { href: '/dashboard/appraisal', label: '査定・買取', text: '申し込んだ査定の状況と結果。' },
    { href: '/dashboard/offers', label: 'オファー', text: '買いたい人からの値段の提案に、承諾・お断り・返事ができます。' },
    { href: '/dashboard/appointments', label: '来店・訪問予約', text: '現車確認や試乗の予約の一覧。' },
    { href: '/dashboard/buyback', label: '買取保証', text: '売れなかったときにBUYMOが買い取る保証の状況。' },
  ] },
  { title: '買う', items: [
    { href: '/dashboard/favorites', label: 'お気に入り', text: '保存した車の一覧。' },
    { href: '/dashboard/searches', label: '保存した検索', text: '条件に合う車が出たらお知らせします。' },
    { href: '/dashboard/cases', label: '取引・案件', text: '進めている取引や依頼の一覧。' },
  ] },
  { title: 'やりとり・お金', items: [
    { href: '/messages', label: 'メッセージ', text: '出品者・購入者・加盟店とのやりとり。' },
    { href: '/dashboard/quotes', label: '見積', text: '届いた見積書の確認。' },
    { href: '/dashboard/invoices', label: '請求書', text: '請求書の確認。' },
    { href: '/dashboard/loans', label: 'ローン', text: 'マイカーローンの申し込み状況。' },
    { href: '/dashboard/warranty', label: '保証', text: '購入した車の保証の内容。' },
  ] },
  { title: 'そのほか・設定', items: [
    { href: '/dashboard/referral', label: '紹介する', text: '自分の紹介リンク。紹介した人が成約するとギフトがもらえます。' },
    { href: '/dashboard/points', label: 'ポイント', text: 'たまったポイントの確認。' },
    { href: '/dashboard/profile', label: 'プロフィール', text: '名前・地域・自己紹介。' },
    { href: '/dashboard/kyc', label: '本人確認', text: '取引に必要な本人確認。' },
    { href: '/dashboard/reviews', label: '評価・レビュー', text: '取引相手からの評価。' },
    { href: '/dashboard/settings', label: '通知・メール設定', text: 'お知らせの受け取り方を変えられます。' },
  ] },
];

const FAQS: GuideFaq[] = [
  { q: 'まず何を見ればいいですか？', a: 'マイページのホームの「やること」です。いま対応が必要なことが、大事な順に並びます。何もなければ、対応待ちのことはありません。' },
  { q: 'お知らせはどこに届きますか？', a: 'サイトのベルのマークの「お知らせ」に届きます。メールのほか、LINEでログインしている方はLINEにも届きます。' },
  { q: '代金のやりとりは安全ですか？', a: 'エスクロー決済で、代金はBUYMOがいったんお預かりします。名義変更などの完了を確認してから、売主に支払われます。' },
  { q: 'わからないときは？', a: '画面の右下のAIチャットに、そのまま質問してください。担当者への問い合わせもできます。' },
];

export default function DashboardGuide() {
  return (
    <GuideView
      eyebrow="マイページ"
      title="マイページの使い方"
      lead="車を売る・買う・やりとりするのに必要なことは、すべてマイページにあります。"
      flows={FLOWS}
      groups={GROUPS}
      faqs={FAQS}
      back={{ href: '/dashboard', label: 'マイページのホームへ' }}
    />
  );
}
