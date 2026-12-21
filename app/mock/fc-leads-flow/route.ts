import { FC_LEADS_FLOW_MOCK_HTML } from './page-html';

// 管理画面「加盟店・プロ希望」（/admin/leads）に「今の段階」と「次にやること」を出す案の確認用モック。
// - 既存ページからリンクしない・サイトマップに載せない。
// - 本番（VERCEL_ENV=production）では 404。プレビュー・ローカルだけで表示する。
// - 検索エンジンに載せない（X-Robots-Tag と meta robots の両方で noindex）。
// - データはダミー。操作の結果はブラウザ内（localStorage）にだけ残り、DB・メール・LINE には何も送らない。
export const dynamic = 'force-dynamic';

const NOINDEX = 'noindex, nofollow, noarchive, nosnippet';

export function GET() {
  if (process.env.VERCEL_ENV === 'production') {
    return new Response('Not Found', {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'x-robots-tag': NOINDEX, 'cache-control': 'no-store' },
    });
  }
  return new Response(FC_LEADS_FLOW_MOCK_HTML, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'x-robots-tag': NOINDEX,
      'cache-control': 'no-store',
    },
  });
}
