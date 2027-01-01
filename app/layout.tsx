import type { Metadata } from 'next';
import './globals.css';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { HideOnChatMobile } from '@/components/HideOnChatMobile';
import { AnnouncementBanner } from '@/components/AnnouncementBanner';
import { NotificationRefresher } from '@/components/NotificationRefresher';
import { BottomNav } from '@/components/BottomNav';
import { AiChatWidget } from '@/components/AiChatWidget';
import { ReferralClaim } from '@/components/ReferralClaim';
import { CompareBar } from '@/components/CompareBar';
import { ScrollReveal } from '@/components/ScrollReveal';
import { HeaderScroll } from '@/components/HeaderScroll';
import { createClient } from '@/lib/supabase/server';
import { getViewerAccess } from '@/lib/viewer';
import type { Announcement } from '@/lib/types';
import { validateEnv } from '@/lib/env';
import { SITE_BASE } from '@/lib/seo';
import { siteGraphJsonLd } from '@/lib/site-graph';

// Validate required environment variables at server startup.
// Throws immediately on missing vars so misconfigured deployments fail fast.
validateEnv();
export const dynamic = 'force-dynamic';

// 本文の Noto Sans JP と、見出しのアクセントに使う明朝（Noto Serif JP）。
// next/font での Google Fonts 取得がビルド時に失敗する（Vercel のビルドで Google Fonts 応答の解析エラー：
// "Cannot read properties of null (reading '1')"）ため、どちらもブラウザ側で Google Fonts から読み込む（<head> の link）。
// --font-noto・--font-serif は globals.css で定義。

export const metadata: Metadata = {
  metadataBase: new URL(SITE_BASE),
  title: {
    default: '中古車の個人売買・ダイレクト販売｜買取保証つきで出品｜BUYMO ダイレクト',
    template: '%s | BUYMO',
  },
  description:
    '中古車の個人売買・ダイレクト販売ならBUYMO（バイモ）。買取保証つきで愛車を出品でき、エスクロー決済・名義変更までオンラインで完結。全国対応。販売店の掲載店募集・FC加盟店募集も行っています。',
  keywords: [
    '中古車', '中古車 個人売買', '中古車 ダイレクト販売', '中古車 オンライン',
    '車 個人間売買', '車 買取', '買取保証', 'エスクロー 中古車', '名義変更代行',
    '車庫証明 代行', '陸送 車', '故障保証 中古車', 'マイカーローン', '中古車 通販',
    'BUYMO', 'バイモ', '合同会社アイズ',
  ],
  applicationName: 'BUYMO ダイレクト',
  authors: [{ name: '合同会社アイズ' }],
  openGraph: {
    siteName: 'BUYMO ダイレクト',
    locale: 'ja_JP',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
  },
  verification: {
    google: '0QseheHMZq4E6TMV_jX4Qq58qJCVwRmGcIxkRb-H_qQ',
  },
  manifest: '/manifest.json',
  themeColor: '#0F766E',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'BUYMO',
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: banner } = await supabase
    .from('announcements')
    .select('id, title, level')
    .eq('published', true)
    .eq('pinned', true)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const ann = banner as Pick<Announcement, 'id' | 'title' | 'level'> | null;

  const viewer = await getViewerAccess();

  return (
    <html lang="ja">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;900&display=swap" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@600;700;900&display=swap" />
      </head>
      {/* 画面下の固定バーぶんの余白は globals.css（下部メニュー・比較バーの実際の高さに合わせる） */}
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(siteGraphJsonLd()),
          }}
        />
        {ann && <AnnouncementBanner id={ann.id} title={ann.title} level={ann.level} />}
        <Header viewer={viewer} />
        {viewer.userId && <NotificationRefresher userId={viewer.userId} />}
        <main className="mx-auto min-h-[calc(100vh-4rem)] max-w-6xl px-4 py-6">{children}</main>
        <ScrollReveal />
        <HeaderScroll />
        <BottomNav />
        <CompareBar />
        <AiChatWidget />
        <ReferralClaim />
        <HideOnChatMobile><Footer /></HideOnChatMobile>
      </body>
    </html>
  );
}
