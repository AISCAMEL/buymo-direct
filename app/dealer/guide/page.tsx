import type { Metadata } from 'next';
import { GuideView, type GuideGroup, type GuideFlow, type GuideFaq } from '@/components/GuideView';

export const metadata: Metadata = { title: '加盟店ページの使い方', robots: { index: false } };

const FLOWS: GuideFlow[] = [
  { title: 'はじめにやること', steps: [
    { t: '店舗情報を仕上げる', d: '店名・連絡先・営業時間・振込先・紹介文。全国の加盟店ページに表示されます。', href: '/dealer/settings' },
    { t: 'アカデミー ステップ1', d: '入門の3コースを終えると、案件を受けられるようになります。', href: '/dealer/academy' },
    { t: 'スタッフを招待', d: '一緒に働く人を招待します（オーナーのみ）。', href: '/dealer/staff' },
    { t: '看板・QRを用意', d: '店頭やチラシに貼るQRで、お客様からの問い合わせを受けられます。', href: '/dealer/qr' },
  ] },
  { title: '車を買い取る（案件の流れ）', steps: [
    { t: '案件を受ける', d: '出張査定・オンライン査定の依頼が届きます。「今日やること」にも出ます。', href: '/dealer/cases' },
    { t: 'ヒアリング・査定', d: 'ヒアリングシートで状態を聞き取り、査定表をつけます。', href: '/dealer/hearing' },
    { t: '本部に相談', d: '査定の金額のジャッジや、資金の立て替えを本部に頼めます。', href: '/dealer/support' },
    { t: '契約・引き取り', d: 'お客様と契約して車を引き取り、案件を完了にします。' },
  ] },
  { title: '車を売る（売り先）', steps: [
    { t: 'BUYMOダイレクトに出す', d: '在庫に登録して公開すると、個人のお客様に直接売れます。', href: '/dealer/listings' },
    { t: 'オークションに出す', d: '業者オークションに出品できます。出品の代行は本部サポートから頼めます。', href: '/dealer/auctions' },
    { t: 'お客様とやりとり', d: '質問や見積の相談はメッセージで届きます。', href: '/messages' },
    { t: '売上・手数料を確認', d: '請求書・手数料の明細でお金の動きを確認します。', href: '/dealer/billing' },
  ] },
  { title: 'お金の流れ', steps: [
    { t: '見積書を作る', d: 'お客様への見積書を作って送れます。', href: '/dealer/quotes' },
    { t: '請求書を出す', d: '作業や取引が終わったら請求書を出します。入金状況もここで。', href: '/dealer/invoices' },
    { t: '本部への手数料', d: '本部への手数料や、締めの請求を確認します。', href: '/dealer/billing' },
  ] },
];

const GROUPS: GuideGroup[] = [
  { title: 'ホーム', items: [
    { href: '/dealer/dashboard', label: '今日やること', text: '対応が必要な案件や手続きが、大事な順に並びます。まずここを見てください。' },
  ] },
  { title: '案件', items: [
    { href: '/dealer/cases', label: '案件（出張査定・オンライン査定）', text: 'お客様からの依頼の一覧。受付・進み具合の管理。' },
    { href: '/dealer/hearing', label: 'ヒアリング', text: '車の状態やご希望を聞き取るシート。印刷もできます。' },
    { href: '/dealer/inspections', label: '査定表', text: '査定の結果を記録します。' },
    { href: '/dealer/support', label: '本部サポート', text: '査定のジャッジ、資金の立て替え、オークション出品の代行などを本部に頼めます。' },
  ] },
  { title: '在庫・売り先', items: [
    { href: '/dealer/listings', label: '在庫（BUYMOダイレクト）', text: '売る車の登録・編集・公開。' },
    { href: '/dealer/auctions', label: 'オークション出品', text: '業者オークションへの出品と状況。' },
  ] },
  { title: 'お金', items: [
    { href: '/dealer/quotes', label: '見積書', text: '見積書の作成・送付。' },
    { href: '/dealer/invoices', label: '請求書', text: '請求書の発行と入金状況。' },
    { href: '/dealer/billing', label: '手数料・明細', text: '本部への手数料と締めの請求。' },
  ] },
  { title: 'アカデミー', items: [
    { href: '/dealer/academy', label: 'アカデミー（48レッスン）', text: 'ステップ1で案件の受付、ステップ2で資金の立て替えが使えるようになります。' },
    { href: '/dealer/onboarding', label: 'はじめに・研修（動画）', text: '加盟直後に見る研修動画。' },
  ] },
  { title: '相談・設定', items: [
    { href: '/community', label: 'コミュニティ', text: '加盟店どうしの相談と、本部からのお知らせ。' },
    { href: '/dealer/settings', label: '店舗設定', text: '店名・連絡先・営業時間・振込先など。' },
    { href: '/dealer/qr', label: '看板・店舗QR', text: '店頭やチラシに使うQRコード。' },
    { href: '/dealer/staff', label: 'スタッフ', text: 'スタッフの招待と権限（オーナー／マネージャー／スタッフ）。' },
  ] },
];

const FAQS: GuideFaq[] = [
  { q: '案件を受けられません', a: 'アカデミーのステップ1（入門の3コース）を終えると、案件を受けられるようになります。' },
  { q: '資金の立て替えを申請できません', a: 'アカデミーのステップ2（実務）を終えると申請できるようになります。立て替えには本部の審査があります。' },
  { q: '査定の金額に自信がありません', a: '「本部サポート」から査定のジャッジを頼めます。写真と状態を送ると、本部が金額を確認します。' },
  { q: 'スタッフの権限の違いは？', a: 'オーナーはすべての操作と振込先の変更、マネージャーは案件・見積・請求・在庫、スタッフは割り当てられた作業が中心です。' },
  { q: 'わからないときは？', a: '画面のAIヘルプにそのまま質問するか、「本部サポート」「コミュニティ」から本部に相談してください。' },
];

export default function DealerGuide() {
  return (
    <GuideView
      eyebrow="加盟店ページ"
      title="加盟店ページの使い方"
      lead="案件の受付から査定・売り先・お金まで、加盟店の仕事はこのページでできます。"
      flows={FLOWS}
      groups={GROUPS}
      faqs={FAQS}
      back={{ href: '/dealer/dashboard', label: '今日やることへ' }}
    />
  );
}
