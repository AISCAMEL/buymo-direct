import type { MetadataRoute } from 'next';

type Freq = NonNullable<MetadataRoute.Sitemap[number]['changeFrequency']>;

/**
 * 検索・AIに載せたい固定ページ（app/sitemap.ts が使う）。ログインが必要なページ・noindex のページ・転送だけのURLは入れない。
 * ページを増やしたら、ここと、必要なら app/llms.txt/route.ts にも足す。
 */
export const PUBLIC_PAGES: { path: string; freq: Freq; priority: number }[] = [
  { path: '', freq: 'daily', priority: 1.0 },
  // 車を探す・売る
  { path: '/listings', freq: 'hourly', priority: 0.9 },
  { path: '/listings/valuation', freq: 'weekly', priority: 0.9 },
  { path: '/sell', freq: 'weekly', priority: 0.8 },
  { path: '/sell/omakase', freq: 'monthly', priority: 0.7 },
  { path: '/haisha', freq: 'monthly', priority: 0.7 },
  { path: '/genre', freq: 'weekly', priority: 0.8 },
  { path: '/area', freq: 'weekly', priority: 0.8 },
  { path: '/parts', freq: 'daily', priority: 0.6 },
  { path: '/market', freq: 'monthly', priority: 0.5 },
  // しくみ・ガイド
  { path: '/about', freq: 'monthly', priority: 0.7 },
  { path: '/questions', freq: 'monthly', priority: 0.8 },
  { path: '/escrow', freq: 'monthly', priority: 0.7 },
  { path: '/transfer', freq: 'monthly', priority: 0.7 },
  { path: '/transport', freq: 'monthly', priority: 0.6 },
  { path: '/documents/necessary', freq: 'monthly', priority: 0.6 },
  { path: '/documents/pictures', freq: 'monthly', priority: 0.5 },
  { path: '/column', freq: 'weekly', priority: 0.7 },
  { path: '/learn', freq: 'weekly', priority: 0.6 },
  { path: '/skills', freq: 'monthly', priority: 0.5 },
  { path: '/referral', freq: 'monthly', priority: 0.5 },
  // 店舗・加盟
  { path: '/dealers', freq: 'weekly', priority: 0.5 },
  { path: '/store/iwaki', freq: 'monthly', priority: 0.6 },
  { path: '/for-shops', freq: 'monthly', priority: 0.5 },
  { path: '/fc', freq: 'monthly', priority: 0.5 },
  { path: '/seminar', freq: 'monthly', priority: 0.4 },
  { path: '/recruit', freq: 'monthly', priority: 0.4 },
  { path: '/join', freq: 'monthly', priority: 0.5 },
  // 会社・規約
  { path: '/company', freq: 'monthly', priority: 0.4 },
  { path: '/contact', freq: 'monthly', priority: 0.4 },
  { path: '/tokushoho', freq: 'yearly', priority: 0.3 },
  { path: '/terms', freq: 'yearly', priority: 0.2 },
  { path: '/privacy', freq: 'yearly', priority: 0.2 },
  { path: '/cancellation', freq: 'yearly', priority: 0.3 },
  { path: '/claims', freq: 'yearly', priority: 0.3 },
  { path: '/login', freq: 'monthly', priority: 0.3 },
  { path: '/signup', freq: 'monthly', priority: 0.4 },
];
