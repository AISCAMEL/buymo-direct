import { blogMockHtml, isBlogMockPage } from '@/lib/kaitori-blog-mock';

// 買取ブログの確認用モック（公開前）。検索除外・サイトマップ非掲載。
export const dynamic = 'force-static';

export function generateStaticParams() {
  return [{ page: 'index' }, { page: 'takaku-uru' }, { page: 'area-fukushima' }];
}

export async function GET(_req: Request, ctx: { params: Promise<{ page: string }> }) {
  const { page } = await ctx.params;
  if (!isBlogMockPage(page)) return new Response('Not found', { status: 404, headers: { 'X-Robots-Tag': 'noindex' } });
  return new Response(blogMockHtml(page), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' },
  });
}
