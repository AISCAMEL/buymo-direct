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
import { OPERATOR } from '@/lib/operator';
import { PHONE_INTL } from '@/lib/contact';
import { SITE_BASE } from '@/lib/seo';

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
    default: 'BUYMO ダイレクト | 買取保証つき 中古車ダイレクト販売',
    template: '%s | BUYMO',
  },
  description:
    '買取保証つきで安心の中古車ダイレクト販売。オンラインで完結、全国どこでもOK。出品・検索・チャット・エスクロー決済・名義変更まで、BUYMOがまるごとサポート。',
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
  const SITE = SITE_BASE;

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
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@graph': [
                {
                  '@type': 'Organization',
                  '@id': `${SITE}/#org`,
                  name: OPERATOR.brandName,
                  legalName: OPERATOR.companyName,
                  url: SITE,
                  email: OPERATOR.email,
                  telephone: PHONE_INTL,
                  areaServed: 'JP',
                  knowsAbout: [
                    '中古車', '中古車の個人間売買', 'ダイレクト販売', 'エスクロー決済',
                    '名義変更代行', '車庫証明代行', '陸送', '故障保証', 'マイカーローン', '買取保証',
                  ],
                  address: {
                    '@type': 'PostalAddress',
                    addressCountry: 'JP',
                    postalCode: OPERATOR.postalCode,
                    addressRegion: OPERATOR.addressRegion,
                    addressLocality: OPERATOR.addressLocality,
                    streetAddress: OPERATOR.streetAddress,
                  },
                  founder: { '@type': 'Person', name: OPERATOR.representative },
                  department: { '@id': `${SITE}/#store` },
                },
                {
                  // 実店舗（Googleビジネスプロフィールと同じ店名・住所）
                  '@type': 'AutoDealer',
                  '@id': `${SITE}/#store`,
                  name: OPERATOR.storeName,
                  url: `${SITE}/store/iwaki`,
                  email: OPERATOR.email,
                  telephone: PHONE_INTL,
                  parentOrganization: { '@id': `${SITE}/#org` },
                  address: {
                    '@type': 'PostalAddress',
                    addressCountry: 'JP',
                    postalCode: OPERATOR.postalCode,
                    addressRegion: OPERATOR.addressRegion,
                    addressLocality: OPERATOR.addressLocality,
                    streetAddress: OPERATOR.streetAddress,
                  },
                  areaServed: [{ '@type': 'City', name: 'いわき市' }, { '@type': 'State', name: '福島県' }],
                },
                {
                  '@type': 'WebSite',
                  '@id': `${SITE}/#website`,
                  url: SITE,
                  name: OPERATOR.serviceName,
                  inLanguage: 'ja-JP',
                  publisher: { '@id': `${SITE}/#org` },
                  potentialAction: {
                    '@type': 'SearchAction',
                    target: { '@type': 'EntryPoint', urlTemplate: `${SITE}/listings?q={search_term_string}` },
                    'query-input': 'required name=search_term_string',
                  },
                },
              ],
            }),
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
