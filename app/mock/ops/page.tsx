import Link from 'next/link';
import { OpsFrame, OPS } from '@/components/OpsMock';

export const dynamic = 'force-static';
export const metadata = { title: '契約・運用・マイページ・会計のモック｜BUYMO', robots: { index: false, follow: false } };

const PAGES = [
  { href: `${OPS}/flows`, t: 'パターン別の運用フロー（12通り）', b: '買取・個人間・業者購入・掲載店・加盟店・買取保証・売れない・キャンセル・申告相違・書類不備・名義変更遅延・入金遅延' },
  { href: `${OPS}/kaitori`, t: 'BUYMO買取の契約ルール', b: 'キャンセル費用・段階入金・手付金の上限・申告相違・現車確認チェックリスト・必要書類（試算つき）' },
  { href: `${OPS}/roles`, t: '立場ごとのマイページの見え方（12通り）', b: '買取・個人売買（売る/買う）・Direct（出品/購入）・無料登録店・掲載店・加盟店審査中・加盟店・SV・本部・メディア管理。入口は1つ、大項目をタップで開く' },
  { href: `${OPS}/partners`, t: '事業者の区分と課金（確定方針：C 段階型）', b: '無料登録→審査→料金表に同意→問い合わせごとの成果課金→加盟店切替で初めて固定費。SV・チャット課金・A／B（不採用）の比較記録。金額は未確定' },
  { href: `${OPS}/ai-calls`, t: 'AI電話（自動音声の確認電話）', b: '買取・個人売買（売る/買う）・掲載店・加盟店審査中・加盟店・SV・本部。台本・担当者への引き継ぎ条件・通話記録・マイページ表示・通知。AIの明示・録音の同意・金額と交渉はAIにさせない' },
  { href: `${OPS}/mypage`, t: 'マイページ（お客様の画面）', b: 'いまの状況・次にやること・電話/引取予定・書類・名義変更・入金予定・連絡・口コミ' },
  { href: `${OPS}/shop`, t: '店舗の画面（加盟店・掲載店）', b: '案件・電話/引取予定・書類・名義変更・入金・問い合わせの判定・口コミ依頼・会計の要約' },
  { href: `${OPS}/accounting`, t: '会計（車両ごとの損益）', b: '仕入・販売・経費・粗利・月次/年次・未入金/未払い・在庫日数・CSV出力' },
  { href: `${OPS}/live`, t: 'マイページのデータ連携（12の立場）', b: 'DBの行の形のデータから立場別マイページを組み立てる。案件・事業者・台帳・会計・AI電話・通知・メディア' },
  { href: `${OPS}/billing`, t: '事業者の状態と成果課金台帳', b: '区分・審査・切替・課金の状態。問い合わせの記録・重複/無効判定・申立て期限・月次集計・未払いの流れ。金額は未確定' },
  { href: `${OPS}/notify`, t: '通知（マイページ・LINE・メール）', b: '通知の一覧・手段の選び方・夜間の扱い・重複防止。送信予定を作るだけで外部送信はしない' },
  { href: `${OPS}/media`, t: 'メディア管理と口コミ', b: '比較・記事・店舗情報・ランキング（公開基準）・エリア/ジャンル。公開前の確認と、口コミの依頼・虚偽の検知' },
  { href: `${OPS}/sns`, t: 'Instagram・プレスリリース・記事の公開準備', b: 'Instagram 9枚とキャプション、無料媒体のプレスリリース下書き、記事の公開手順。投稿・送信・公開はしていない' },
  { href: '/mock/legal', t: '契約・規約・手続きの文書（00〜12）', b: '契約書案・利用規約案・運用ルール・法務確認リスト・外部サービス候補' },
];

export default function OpsIndex() {
  return (
    <OpsFrame current={OPS} title="契約・運用・マイページ・会計" lead="入口から先（契約→書類→引渡し→入金→名義変更→完了→口コミ）を回すための設計と画面の見本です。本番のデータにはつないでいません。">
      <ul className="grid gap-3 sm:grid-cols-2">
        {PAGES.map((p) => (
          <li key={p.href}>
            <Link href={p.href} className="card card-accent flex h-full flex-col gap-1 p-4 hover:shadow-md">
              <span className="font-black text-navy-800">{p.t}</span>
              <span className="text-sm text-slate-600">{p.b}</span>
              <span className="text-xs text-slate-400">{p.href}</span>
            </Link>
          </li>
        ))}
      </ul>
    </OpsFrame>
  );
}
