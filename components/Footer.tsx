import Link from 'next/link';
import Image from 'next/image';
import { MessageCircle } from 'lucide-react';
import { LINE_URL, PHONE_DISPLAY, PHONE_HOURS, PHONE_TEL } from '@/lib/contact';
import { OPERATOR } from '@/lib/operator';
import { getViewerAccess } from '@/lib/viewer';

type FooterLink = { label: string; href: string; biz?: boolean; hideForAdmin?: boolean };

const FOOTER_LINKS: { heading: string; links: FooterLink[] }[] = [
  {
    heading: '個人売買',
    links: [
      { label: '車を探す', href: '/listings' },
      { label: '車を出品する', href: '/sell' },
      { label: 'おまかせ出品', href: '/sell/omakase' },
      { label: 'エスクロー決済', href: '/escrow' },
      { label: '名義変更代行', href: '/transfer' },
      { label: '陸送・車の輸送', href: '/transport' },
      { label: '市場価格くらべ', href: '/market' },
    ],
  },
  {
    heading: '買取査定',
    links: [
      { label: '無料で査定する', href: '/listings/valuation' },
      { label: '全国の掲載店・加盟店（直接相談）', href: '/dealers' },
      { label: '必要書類', href: '/documents/necessary' },
      { label: '廃車買取', href: '/haisha' },
      { label: '写真の撮り方ガイド', href: '/documents/pictures' },
      { label: 'プロに頼めるサービス一覧', href: '/skills' },
      { label: '車買取の専用サイト（いわき・福島）', href: 'https://kaitori.buymo.me/' },
    ],
  },
  {
    heading: '掲載店・加盟店',
    links: [
      { label: '掲載店募集（販売店の掲載）', href: '/for-shops', biz: true, hideForAdmin: true },
      { label: '買取を学ぶ（オンライン講座）', href: '/learn', biz: true },
    ],
  },
  {
    heading: 'BUYMOについて',
    links: [
      { label: '紹介する（成約で特典）', href: '/referral' },
      { label: '会社概要', href: '/company' },
      { label: 'コラム', href: '/column' },
      { label: 'よくある質問', href: '/questions' },
      { label: 'お問い合わせ', href: '/contact' },
      { label: '利用規約', href: '/terms' },
      { label: 'プライバシーポリシー', href: '/privacy' },
      { label: 'キャンセルポリシー', href: '/cancellation' },
      { label: '特定商取引法に基づく表記', href: '/tokushoho' },
    ],
  },
];

import { AREAS, AREA_REGIONS, GENRES } from '@/lib/catalog';

export async function Footer() {
  // ログイン済みの一般会員には、業販・加盟・募集系の導線を出さない。
  const access = await getViewerAccess();
  const hideBiz = access.loggedIn && !access.businessTrack;
  // 本部（管理者）には掲載店募集を出さない（hideForAdmin のリンク）。

  return (
    <footer className="border-t-2 border-mustard-500 bg-navy-700 px-4 py-14 text-navy-200">
      <div className="mx-auto max-w-5xl">
        {/* ロゴ + タグライン */}
        <div className="mb-10 flex flex-col gap-1.5">
          <Link href="/" className="w-fit" aria-label="BUYMO ダイレクト トップへ">
            {/* 紺背景なので白抜き版（public/brand/buymo-logo-white.png） */}
            <Image src="/brand/buymo-logo-white.png" alt="BUYMO" width={1089} height={559} sizes="120px" className="h-12 w-auto" />
          </Link>
          <p className="text-sm">買取保証つき 中古車ダイレクト販売 ／ {OPERATOR.companyName}</p>
          <p className="text-xs leading-relaxed">
            <Link href="/store/iwaki" className="font-bold hover:text-white">{OPERATOR.storeName}</Link>　{OPERATOR.address}<br />
            お電話：<a href={PHONE_TEL} className="font-bold hover:text-white">{PHONE_DISPLAY}</a>（{PHONE_HOURS}）
          </p>
          <a
            href={LINE_URL}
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
          {FOOTER_LINKS.map(({ heading, links }) => ({ heading, links: links.filter((l) => !(hideBiz && l.biz) && !(access.isAdmin && l.hideForAdmin)) }))
            .filter(({ links }) => links.length > 0)
            .map(({ heading, links }) => (
            <div key={heading}>
              <h4 className="mb-4 text-xs font-black uppercase tracking-widest text-white">{heading}</h4>
              <ul className="space-y-2.5">
                {links.map(({ label, href }) => (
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

        {/* 対応エリア・買取ジャンル（メニューには出さず、ここから各ページへ。検索エンジン向けの入口にもなる） */}
        <div className="mb-10 space-y-3 border-t-2 border-mustard-500 pt-6">
          <details className="group">
            <summary className="cursor-pointer text-xs font-black tracking-widest text-white">対応エリア（全国47都道府県の車買取）</summary>
            <div className="mt-3 space-y-2">
              {AREA_REGIONS.map((region) => (
                <p key={region} className="text-xs leading-relaxed">
                  <span className="mr-2 font-bold text-white/80">{region}</span>
                  {AREAS.filter((a) => a.region === region).map((a, i) => (
                    <span key={a.slug}>
                      {i > 0 && <span className="text-white/30"> ／ </span>}
                      <Link href={`/area/${a.slug}`} className="hover:text-white">{a.name}</Link>
                    </span>
                  ))}
                </p>
              ))}
              <Link href="/area" className="inline-block text-xs font-bold text-white/80 hover:text-white">対応エリア一覧 →</Link>
            </div>
          </details>
          <details className="group">
            <summary className="cursor-pointer text-xs font-black tracking-widest text-white">買取ジャンル（廃車・事故車・人気車種など）</summary>
            <p className="mt-3 text-xs leading-relaxed">
              {GENRES.filter((g) => g.cat !== 'parts').map((g, i) => (
                <span key={g.slug}>
                  {i > 0 && <span className="text-white/30"> ／ </span>}
                  <Link href={`/genre/${g.slug}`} className="hover:text-white">{g.buyback}</Link>
                </span>
              ))}
            </p>
            <Link href="/genre" className="mt-2 inline-block text-xs font-bold text-white/80 hover:text-white">買取ジャンル一覧 →</Link>
          </details>
        </div>

        {/* コピーライト */}
        <div className="border-t border-white/10 pt-6 text-center text-xs text-navy-200">
          © 2026 BUYMO ダイレクト ／ 合同会社アイズ. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
