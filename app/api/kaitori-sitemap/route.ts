import { kaitoriSitemapXml } from '@/lib/kaitori-sitemap';
import { publishedKaitoriColumns } from '@/lib/marketing/drafts';

// kaitori.buymo.me のサイトマップ（トップ・ジャンル別・買取コラム）。
// 買取コラムは公開記事があるときだけ載る（lib/kaitori-sitemap.ts）。
export const revalidate = 3600;

export async function GET() {
  const cols = await publishedKaitoriColumns(500);
  return new Response(kaitoriSitemapXml(cols), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
