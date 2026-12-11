import { columnIndexHtml } from '@/lib/marketing/column-page';
import { publishedKaitoriColumns } from '@/lib/marketing/drafts';

// 買取コラムの一覧（kaitori.buymo.me/column で表示。next.config.ts の rewrites）
export const revalidate = 600;

export async function GET() {
  const list = await publishedKaitoriColumns(200);
  return new Response(columnIndexHtml(list), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600' } });
}
