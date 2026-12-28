import { KAITORI_ORIGIN, LP_PAGE_PATHS } from '@/lib/kaitori-genres';
import LASTMOD, { type LastmodMap } from '@/lib/kaitori-lastmod';

// kaitori.buymo.me/sitemap.xml の中身。
// 載せるページは LP_PAGE_PATHS（ジャンル別＋地域）から自動で決まり、更新日は文面が変わったときに自動で変わる
// （lib/kaitori-lastmod.json）。手で書き足す場所は無い。
// 買取コラムは「公開済みの記事が1件以上あるとき」だけ一覧（/column）と各記事を載せる。
// 記事が無い間は /column を載せない（中身の無いページを検索エンジンに案内しないため）。
// 記事を公開すると、次の再生成（app/api/kaitori-sitemap の revalidate）で自動的に戻る。
export type SitemapColumn = { payload: { slug: string }; published_at?: string | null; updated_at?: string | null };
export type SitemapUrl = { loc: string; lastmod: string };

export function kaitoriSitemapUrls(cols: SitemapColumn[], lastmod: LastmodMap = LASTMOD): SitemapUrl[] {
  const dateOf = (page: string) => {
    const d = lastmod[page]?.date;
    if (!d) throw new Error(`サイトマップの更新日がありません：/${page}（npm run build:kaitori-lp を実行してください）`);
    return d;
  };
  const urls: SitemapUrl[] = [
    { loc: `${KAITORI_ORIGIN}/`, lastmod: dateOf('') },
    ...LP_PAGE_PATHS.map((p) => ({ loc: `${KAITORI_ORIGIN}/${p}`, lastmod: dateOf(p) })),
  ];
  const published = cols.filter((c) => c.payload?.slug);
  if (published.length > 0) {
    urls.push({ loc: `${KAITORI_ORIGIN}/column`, lastmod: (published[0].published_at ?? dateOf('')).slice(0, 10) });
    for (const c of published) {
      urls.push({ loc: `${KAITORI_ORIGIN}/column/${c.payload.slug}`, lastmod: (c.updated_at ?? c.published_at ?? dateOf('')).slice(0, 10) });
    }
  }
  return urls;
}

export function kaitoriSitemapXml(cols: SitemapColumn[], lastmod: LastmodMap = LASTMOD): string {
  const urls = kaitoriSitemapUrls(cols, lastmod);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod}</lastmod></url>`).join('\n')}\n</urlset>\n`;
}
