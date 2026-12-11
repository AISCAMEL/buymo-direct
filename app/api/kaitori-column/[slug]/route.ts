import { columnPageHtml } from '@/lib/marketing/column-page';
import { kaitoriColumnBySlug } from '@/lib/marketing/drafts';

// 買取コラムの記事（kaitori.buymo.me/column/<slug>）
export const revalidate = 600;

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) return new Response('Not found', { status: 404 });
  const d = await kaitoriColumnBySlug(slug);
  if (!d) return new Response('<!doctype html><meta charset="utf-8"><title>ページが見つかりません｜BUYMO 車買取</title><p style="font-family:sans-serif;padding:24px">お探しの記事は見つかりませんでした。<a href="/column">買取コラムの一覧へ</a></p>', { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  return new Response(columnPageHtml(d), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600' } });
}
