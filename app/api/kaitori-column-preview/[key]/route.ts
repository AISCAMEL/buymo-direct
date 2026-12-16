import { columnPageHtml } from '@/lib/marketing/column-page';
import { preparedColumn } from '@/lib/marketing/prepared-columns';
import type { Draft, KaitoriColumnPayload } from '@/lib/marketing/drafts';

// 用意済みコラムの確認用（Preview だけ）。本番では 404。検索には載せない。
// 公開は管理画面の承認で行い、公開ページは kaitori.buymo.me/column/<slug>。
export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ key: string }> }) {
  const notFound = new Response('Not found', { status: 404, headers: { 'X-Robots-Tag': 'noindex, nofollow' } });
  if (process.env.VERCEL_ENV === 'production') return notFound;
  const c = preparedColumn((await ctx.params).key);
  if (!c) return notFound;
  const origin = new URL(req.url).origin;
  const now = new Date().toISOString();
  // Preview では画像の確認のため、OGP 画像だけこの Preview のURLで出す（本番では kaitori.buymo.me）
  const payload: KaitoriColumnPayload = { ...c.payload, ogImage: c.payload.ogImage ? `${origin}${c.payload.ogImage}` : null };
  const d: Draft<KaitoriColumnPayload> = {
    id: 'preview', channel: 'kaitori_column', status: 'published', title: payload.title, payload, source_ref: `prepared:${c.key}`,
    scheduled_at: null, approved_by: null, approved_at: null, published_at: now, result: null, created_at: now, updated_at: now,
  };
  return new Response(columnPageHtml(d, { robots: 'noindex, nofollow' }), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' },
  });
}
