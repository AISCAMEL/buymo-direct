import Link from 'next/link';
import { Car, MessageCircle } from 'lucide-react';
import { getViewerAccess } from '@/lib/viewer';

type FooterLink = { label: string; href: string; biz?: boolean };

const FOOTER_LINKS: { heading: string; links: FooterLink[] }[] = [
  {
    heading: '売る（買取・ダイレクト）',
    links: [
      { label: '無料査定（買取）', href: '/listings/valuation' },
      { label: 'ダイレクト販売で出品', href: '/sell' },
      { label: 'かんたん出品ウィザード', href: '/sell/wizard' },
      { label: 'おまかせ出品', href: '/sell/omakase' },
    ],
  },
  {
    heading: '買う（ダイレクト）',
    links: [
      { label: '車を探す', href: '/listings' },
      { label: 'ジャンルから探す', href: '/genre' },
      { label: 'エリアから探す', href: '/area' },
      { label: '地図から探す', href: '/listings/map' },
      { label: 'パーツオークション', href: '/parts' },
      { label: 'ローン審査', href: '/loan/apply' },
      { label: '加盟店一覧', href: '/dealers', biz: true },
    ],
  },
  {
    heading: 'サービス',
    links: [
      { label: 'エスクロー決済', href: '/escrow' },
      { label: '名義変更代行', href: '/transfer' },
      { label: '必要書類案内', href: '/documents/necessary' },
      { label: '写真の撮り方', href: '/documents/pictures' },
      { label: '陸送手配', href: '/transport' },
      { label: '廃車買取（その場提示）', href: '/haisha' },
      { label: '故障・修理の相談', href: '/contact?topic=repair' },
      { label: '車のプロを探す', href: '/dealers' },
      { label: 'サービス一覧（スキル）', href: '/skills' },
      { label: '車のプロ募集（加盟）', href: '/recruit', biz: true },
      { label: '加盟店・プロ登録（無料）', href: '/join', biz: true },
    ],
  },
  {
    heading: '運営',
    links: [
      { label: '会社概要', href: '/company' },
      { label: '初めての方へ', href: '/about' },
      { label: 'よくある質問', href: '/questions' },
      { label: 'コラム', href: '/column' },
      { label: 'お知らせ', href: '/announcements' },
      { label: 'プライバシーポリシー', href: '/privacy' },
      { label: '利用規約', href: '/terms' },
      { label: 'キャンセルポリシー', href: '/cancellation' },
      { label: 'クレーム・返品対応', href: '/claims' },
      { label: '特定商取引法', href: '/tokushoho' },
      { label: 'お問い合わせ', href: '/contact' },
    ],
  },
];

export async function Footer() {
  // ログイン済みの一般会員には、業販・加盟・募集系の導線を出さない。
  const access = await getViewerAccess();
  const hideBiz = access.loggedIn && !access.businessTrack;

  return (
    <footer className="bg-navy-700 px-4 py-14 text-navy-200">
      <div className="mx-auto max-w-5xl">
        {/* ロゴ + タグライン */}
        <div className="mb-10 flex flex-col gap-1.5">
          <div className="flex items-center gap-2 text-white">
            <Car className="h-6 w-6" />
            <span className="flex items-center gap-1.5 text-lg font-black tracking-tight">
              BUYMO<span className="rounded-md bg-gold-500 px-1.5 py-0.5 text-base font-black leading-none text-navy-900">BD</span>
            </span>
          </div>
          <p className="text-sm">買取保証つき 中古車ダイレクト販売 ／ 合同会社アイズ</p>
          <a
            href="https://lin.ee/XgqhlBu"
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex w-fit items-center gap-2 rounded-full bg-[#06C755] px-4 py-2 text-sm font-black text-white transition hover:opacity-90"
          >
            <MessageCircle className="h-4 w-4" />
            公式LINE
          </a>
        </div>

        {/* リンク（4列） */}
        <div className="mb-10 grid grid-cols-2 gap-8 sm:grid-cols-4">
          {FOOTER_LINKS.map(({ heading, links }) => (
            <div key={heading}>
              <h4 className="mb-4 text-xs font-black uppercase tracking-widest text-white">{heading}</h4>
              <ul className="space-y-2.5">
                {links.filter((l) => !(hideBiz && l.biz)).map(({ label, href }) => (
                  <li key={label}>
                    <Link href={href} className="text-sm transition hover:text-white">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* コピーライト */}
        <div className="border-t border-white/10 pt-6 text-center text-xs text-navy-200">
          © 2026 BUYMO ダイレクト ／ 合同会社アイズ. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
