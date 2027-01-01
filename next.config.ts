import type { NextConfig } from 'next';
import { AREA_INDEX, KAITORI_AREAS } from './lib/kaitori-areas';
import { KAITORI_ORIGIN, PUBLISHED_GENRES } from './lib/kaitori-genres';
import { LEGACY_KAITORI_HOSTS, legacyKaitoriNextRedirects } from './lib/kaitori-legacy';

// 買取LPの地域ページ（kaitori.buymo.me/area・/area/iwaki など）。ほかの /area/<県> は buymo.me のページのまま
const KAITORI_AREA_SLUGS = KAITORI_AREAS.map((a) => a.slug).join('|');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // マイグレーションの確認・適用（lib/migrations.ts）が実行時に SQL ファイルを読むため、関数に同梱する
  outputFileTracingIncludes: {
    '/api/migrations/status': ['./supabase/migrations/**/*.sql'],
    '/api/admin/migrations': ['./supabase/migrations/**/*.sql'],
    '/admin/migrations': ['./supabase/migrations/**/*.sql'],
    '/admin/inquiries': ['./supabase/migrations/**/*.sql'],
  },
  compress: true,
  poweredByHeader: false,

  images: {
    remotePatterns: [
      // Supabase Storage public URLs (project-specific subdomains)
      { protocol: 'https', hostname: '*.supabase.co' },
      // Supabase Storage alternative domain
      { protocol: 'https', hostname: '*.supabase.in' },
      // BUYMO 本体サイトの車種イメージ（デモ出品のサンプル画像に使用）
      { protocol: 'https', hostname: 'buymo.me' },
      // デモ用プレースホルダー画像（アバター等）
      { protocol: 'https', hostname: 'picsum.photos' },
    ],
    formats: ['image/avif', 'image/webp'],
  },

  experimental: {
    // Inline critical CSS to reduce render-blocking resources
    optimizeCss: true,
    // アイコンのバレル import をツリーシェイクして初期JSを削減（174ファイルで使用）
    optimizePackageImports: ['lucide-react'],
  },

  async headers() {
    return [
      // 開発・確認用のアドレス（buymo-direct.vercel.app など）は検索結果に出さない。robots.txt で止めるとこの指定が読まれないので、クロールは許可したままにする
      { source: '/:path*', has: [{ type: 'host', value: '.*\\.vercel\\.app' }], headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
      {
        source: '/((?!embed/).*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            // camera=(self)：出品の写真撮影（自サイトのみ）。マイク等の制限はそのまま。
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(), geolocation=(self), interest-cohort=()',
          },
        ],
      },
    ];
  },

  // 今の buymo.me（静的サイト：本部画面・加盟店ページ・LINEミニアプリ・会員ページなど）は
  // そのままのURLで動かす。このサイトにないページは、旧サイト（LEGACY_SITE_URL）を裏側で表示する。
  async rewrites() {
    const legacy = (process.env.LEGACY_SITE_URL ?? 'https://buymo-legacy-ais-projects-32d56b50.vercel.app').replace(/\/$/, '');
    return {
      beforeFiles: [
        // 新しい買取LP（静的ページ public/lp/kaitori/index.html）。kaitori.buymo.me のトップで表示する
        { source: '/', has: [{ type: 'host', value: 'kaitori.buymo.me' }], destination: '/lp/kaitori/index.html' },
        { source: '/lp/kaitori', destination: '/lp/kaitori/index.html' },
        // 買取LPのジャンル別ページ（kaitori.buymo.me/kei など。生成：npm run build:kaitori-lp）と、買取LP用のサイトマップ・robots.txt
        ...(PUBLISHED_GENRES.length ? [
          { source: `/:genre(${PUBLISHED_GENRES.map((g) => g.slug).join('|')})`, has: [{ type: 'host' as const, value: 'kaitori.buymo.me' }], destination: '/lp/kaitori/:genre/index.html' },
          { source: `/lp/kaitori/:genre(${PUBLISHED_GENRES.map((g) => g.slug).join('|')})`, destination: '/lp/kaitori/:genre/index.html' },
        ] : []),
        // 地域ページ（福島県の対応エリア。生成：npm run build:kaitori-lp）
        ...[{ from: '', has: [{ type: 'host' as const, value: 'kaitori.buymo.me' }] }, { from: '/lp/kaitori', has: undefined }].flatMap(({ from, has }) => [
          { source: `${from}/${AREA_INDEX.path}`, ...(has && { has }), destination: `/lp/kaitori/${AREA_INDEX.path}/index.html` },
          { source: `${from}/${AREA_INDEX.path}/:area(${KAITORI_AREA_SLUGS})`, ...(has && { has }), destination: `/lp/kaitori/${AREA_INDEX.path}/:area/index.html` },
        ]),
        // kaitori.buymo.me のサイトマップは、公開した買取コラムも載る動的なもの（app/api/kaitori-sitemap）
        { source: '/sitemap.xml', has: [{ type: 'host', value: 'kaitori.buymo.me' }], destination: '/api/kaitori-sitemap' },
        // 買取コラム（kaitori.buymo.me/column・/column/<slug>。承認して公開したものだけ）
        { source: '/column', has: [{ type: 'host', value: 'kaitori.buymo.me' }], destination: '/api/kaitori-column' },
        { source: '/column/:slug', has: [{ type: 'host', value: 'kaitori.buymo.me' }], destination: '/api/kaitori-column/:slug' },
        { source: '/lp/kaitori/column', destination: '/api/kaitori-column' },
        { source: '/lp/kaitori/column/:slug', destination: '/api/kaitori-column/:slug' },
        { source: '/robots.txt', has: [{ type: 'host', value: 'kaitori.buymo.me' }], destination: '/lp/kaitori/robots.txt' },
        // 廃車買取LP（静的ページ public/lp/haisha/index.html）。haisha.buymo.me のトップで表示する
        { source: '/', has: [{ type: 'host', value: 'haisha.buymo.me' }], destination: '/lp/haisha/index.html' },
        { source: '/lp/haisha', destination: '/lp/haisha/index.html' },
        { source: '/sitemap.xml', has: [{ type: 'host', value: 'haisha.buymo.me' }], destination: '/lp/haisha/sitemap.xml' },
        { source: '/robots.txt', has: [{ type: 'host', value: 'haisha.buymo.me' }], destination: '/lp/haisha/robots.txt' },
      ],
      afterFiles: [],
      // 旧サイトに回すのは「旧サイトにあるもの」だけ：ファイル（.html・画像・CSS・JSなど）と旧サイトのフォルダ。
      // それ以外の見つからないURLは、新サイトの「ページが見つかりません」を出す。
      fallback: [
        { source: '/:dir(liff|kaitori|store|assets|embed|img|images|css|js)/:rest*', destination: `${legacy}/:dir/:rest*` },
        { source: '/:file((?:.*/)?[^/]+\\.[A-Za-z0-9]{2,5})', destination: `${legacy}/:file` },
      ],
    };
  },

  async redirects() {
    // 旧・車買取サイト（kaitori.carmelonline.jp）の転送は最初に判定する（lib/kaitori-legacy.ts・旧ページごとに 301）。
    // ほかの転送は旧ドメインでは働かせない（旧ドメインの中で転送が何段も続かないように）。
    const notLegacy = LEGACY_KAITORI_HOSTS.map((value) => ({ type: 'host' as const, value }));
    return [...legacyKaitoriNextRedirects(), ...[
      { source: '/home', destination: '/', permanent: true },
      // 買取LPの正規の場所は kaitori.buymo.me。buymo.me/lp/kaitori で開くと、ページ内のジャンル・コラムへのリンク（/kei・/column など）が
      // 買取LPの中に届かないので、同じ中身の kaitori.buymo.me のページへ送る（広告の ?utm_… はそのまま引き継がれる）
      ...['buymo.me', 'www.buymo.me'].flatMap((value) => [
        { source: '/lp/kaitori', destination: `${KAITORI_ORIGIN}/` },
        { source: '/lp/kaitori/index.html', destination: `${KAITORI_ORIGIN}/` },
        { source: `/lp/kaitori/:page(${[...PUBLISHED_GENRES.map((g) => g.slug), AREA_INDEX.path, 'column'].join('|')})`, destination: `${KAITORI_ORIGIN}/:page` },
        { source: `/lp/kaitori/${AREA_INDEX.path}/:area(${KAITORI_AREA_SLUGS})`, destination: `${KAITORI_ORIGIN}/${AREA_INDEX.path}/:area` },
        { source: '/lp/kaitori/column/:slug', destination: `${KAITORI_ORIGIN}/column/:slug` },
      ].map((r) => ({ ...r, has: [{ type: 'host' as const, value }], permanent: false }))),
      // 旧サイトのフォルダ（LINEミニアプリ・店舗ページ等）は index.html を明示して表示（相対パスの画像・CSSを正しく読むため）
      { source: '/:dir(liff)', destination: '/:dir/index.html', permanent: false },
      // 車買取のLINEミニアプリは、サイトの中の /line（同じ会員・同じデータ）に一本化
      { source: '/kaitori', destination: '/line', permanent: false },
      { source: '/kaitori/index.html', destination: '/line', permanent: false },
      // 旧サイトのページのうち、新サイトに同じ役割のページがあるものは新しいページへ転送（SEO 301）
      { source: '/buymo.html', destination: '/listings/valuation', permanent: true },
      { source: '/buymo-partner.html', destination: '/recruit', permanent: true },
      // 旧会員ページ（LINE の「進み具合を見る」ボタンの行き先）→ 申込状況のページ。行き先を変えることがあるので一時転送にする
      { source: '/member.html', destination: '/status', permanent: false },
      { source: '/portal-login.html', destination: '/login', permanent: true },
      { source: '/documents', destination: '/documents/necessary', permanent: true },
      { source: '/documents/index.html', destination: '/documents/necessary', permanent: true },
      { source: '/column/index.html', destination: '/column', permanent: true },
      // 旧「店舗」ページ：一覧は全国の加盟店へ、いわき本店は福島県の車買取ページへ
      { source: '/store', destination: '/dealers', permanent: true },
      { source: '/store/index.html', destination: '/dealers', permanent: true },
      { source: '/store/iwaki/index.html', destination: '/store/iwaki', permanent: true },
      { source: '/store/:slug((?!iwaki$).*)', destination: '/dealers', permanent: true },
      { source: '/register', destination: '/signup', permanent: true },
      // フッターの公開ページ（キャンセルポリシー・掲載店／加盟店一覧・FC説明会）が、別名のURLで開かれても404にしない
      { source: '/cancellation-policy', destination: '/cancellation', permanent: false },
      { source: '/shops', destination: '/dealers', permanent: false },
      { source: '/fc/seminar', destination: '/seminar', permanent: false },
      // 旧 buymo.me（静的サイト）URL からの引き継ぎ（SEO 301）
      // 旧サイトのエリア・ジャンルのページ（/area/<県>/index.html など。正規URLが末尾スラッシュ付きだった）は、
      // 新しいページ（末尾スラッシュなしが正規）へ転送する。旧ページが裏で表示され続けると、正規URLの指定が食い違う
      { source: '/area/index.html', destination: '/area', permanent: true },
      { source: '/area/:slug/index.html', destination: '/area/:slug', permanent: true },
      { source: '/genre/index.html', destination: '/genre', permanent: true },
      { source: '/genre/:slug/index.html', destination: '/genre/:slug', permanent: true },
      { source: '/genre/:slug/:area/index.html', destination: '/genre/:slug/:area', permanent: true },
      { source: '/index.html', destination: '/', permanent: true },
      // コラム：/column/<slug>.html → /column/<slug>
      { source: '/column/soba.html', destination: '/column/soba', permanent: true },
      { source: '/column/jiko.html', destination: '/column/jiko', permanent: true },
      { source: '/column/shorui.html', destination: '/column/shorui', permanent: true },
      { source: '/column/timing.html', destination: '/column/timing', permanent: true },
      { source: '/column/net.html', destination: '/column/net', permanent: true },
      { source: '/column/keitora.html', destination: '/column/keitora', permanent: true },
      { source: '/column/detail.html', destination: '/column', permanent: false },
      // トップレベル .html ページ → 統合先ルート
      { source: '/appraisal.html', destination: '/listings/valuation', permanent: true },
      { source: '/buymo-contact.html', destination: '/contact', permanent: true },
      { source: '/privacy.html', destination: '/privacy', permanent: true },
      { source: '/tokushoho.html', destination: '/tokushoho', permanent: true },
      { source: '/houjin.html', destination: '/dealers', permanent: true },
      // AUC-AGENT（オークション購入・出品代行）は別サイトに移転済み → auc.aiscompany.jp へ
      // 本部は新しい運営管理を使う（旧 本部画面 → 新しい管理画面の該当ページ）
      { source: '/hq.html', destination: '/admin', permanent: false },
      { source: '/hq-dashboard.html', destination: '/admin', permanent: false },
      { source: '/hq-academy.html', destination: '/admin/academy', permanent: false },
      { source: '/hq-column.html', destination: '/admin/columns', permanent: false },
      { source: '/hq-documents.html', destination: '/admin/invoices', permanent: false },
      { source: '/hq-leads.html', destination: '/admin/franchise', permanent: false },
      { source: '/hq-notices.html', destination: '/admin/announcements', permanent: false },
      { source: '/hq-stores.html', destination: '/admin/dealers', permanent: false },
      { source: '/report.html', destination: '/admin', permanent: false },
      // 旧本部ログイン（メールアドレスだけで入れた）は閉鎖。本部の入口は /login（管理者の権限があるアカウントだけ /admin に入れる）
      { source: '/hq-login.html', destination: '/login?redirect=/admin', permanent: false },
      { source: '/hq-recruit.html', destination: '/admin/leads', permanent: false },
      { source: '/:hq(hq-today|hq-payments|hq-billing|hq-auctions|hq-kaitori-line|hq-manual|hq-partner-activity|hq-partner-docs|hq-partner-progress).html', destination: '/admin', permanent: false },
      { source: '/auc-agent.html', destination: 'https://auc.aiscompany.jp/clp/12/', permanent: true },
      { source: '/sell.html', destination: 'https://auc.aiscompany.jp/clp/12/', permanent: true },
      { source: '/shipping.html', destination: 'https://auc.aiscompany.jp/clp/12/', permanent: true },
      { source: '/login.html', destination: 'https://auc.aiscompany.jp/clp/12/', permanent: true },
      { source: '/mypage.html', destination: 'https://auc.aiscompany.jp/clp/12/', permanent: true },
    ].map((r) => ({ ...r, missing: notLegacy }))];
  },
};

export default nextConfig;
