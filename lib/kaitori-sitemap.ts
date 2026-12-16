import { KAITORI_ORIGIN, PUBLISHED_GENRES } from '@/lib/kaitori-genres';
import { GENRE_CONTENT, TOP_META } from '@/lib/kaitori-genres-content';

// kaitori.buymo.me/sitemap.xml の中身。
// 買取コラムは「公開済みの記事が1件以上あるとき」だけ一覧（/column）と各記事を載せる。
// 記事が無い間は /column を載せない（中身の無いページを検索エンジンに案内しないため）。
// 記事を公開すると、次の再生成（app/api/kaitori-sitemap の revalidate）で自動的に戻る。
export type SitemapColumn = { payload: { slug: string }; published_at?: string | null; updated_at?: string | null };
export type SitemapUrl = { loc: string; lastmod: string };

export function kaitoriSitemapUrls(cols: SitemapColumn[]): SitemapUrl[] {
  const urls: SitemapUrl[] = [
    { loc: `${KAITORI_ORIGIN}/`, lastmod: TOP_META.updated },
    ...PUBLISHED_GENRES.map((g) => ({ loc: `${KAITORI_ORIGIN}/${g.slug}`, lastmod: GENRE_CONTENT[g.slug]?.updated ?? TOP_META.updated })),
  ];
  const published = cols.filter((c) => c.payload?.slug);
  if (published.length > 0) {
    urls.push({ loc: `${KAITORI_ORIGIN}/column`, lastmod: (published[0].published_at ?? TOP_META.updated).slice(0, 10) });
    for (const c of published) {
      urls.push({ loc: `${KAITORI_ORIGIN}/column/${c.payload.slug}`, lastmod: (c.updated_at ?? c.published_at ?? TOP_META.updated).slice(0, 10) });
    }
  }
  return urls;
}

export function kaitoriSitemapXml(cols: SitemapColumn[]): string {
  const urls = kaitoriSitemapUrls(cols);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod}</lastmod></url>`).join('\n')}\n</urlset>\n`;
}
