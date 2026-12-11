import { KAITORI_ORIGIN, PUBLISHED_GENRES } from '@/lib/kaitori-genres';
import { GENRE_CONTENT, TOP_META } from '@/lib/kaitori-genres-content';
import { publishedKaitoriColumns } from '@/lib/marketing/drafts';

// kaitori.buymo.me のサイトマップ（トップ・ジャンル別・買取コラム）。公開した買取コラムが自動で載る。
export const revalidate = 3600;

export async function GET() {
  const cols = await publishedKaitoriColumns(500);
  const urls = [
    { loc: `${KAITORI_ORIGIN}/`, lastmod: TOP_META.updated },
    ...PUBLISHED_GENRES.map((g) => ({ loc: `${KAITORI_ORIGIN}/${g.slug}`, lastmod: GENRE_CONTENT[g.slug]?.updated ?? TOP_META.updated })),
    { loc: `${KAITORI_ORIGIN}/column`, lastmod: (cols[0]?.published_at ?? new Date().toISOString()).slice(0, 10) },
    ...cols.map((c) => ({ loc: `${KAITORI_ORIGIN}/column/${c.payload.slug}`, lastmod: (c.updated_at ?? c.published_at ?? '').slice(0, 10) })),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod}</lastmod></url>`).join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
