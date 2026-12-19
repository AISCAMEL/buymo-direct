import { BUYMO_FC_MOCK_HTML } from './lp-html';

// バイモFC（車買取FC加盟店募集）単体LPの「確認用モック」。
// - 既存の /fc とは別物。既存ページからリンクしない・サイトマップに載せない。
// - サイト共通のヘッダー・フッター（app/layout.tsx）を通さないよう、ページではなく
//   ルートハンドラで単体のHTMLを返す。
// - 本番（VERCEL_ENV=production）では 404。プレビュー・ローカルだけで表示する。
// - 検索エンジンに載せない（X-Robots-Tag と meta robots の両方で noindex）。
// - フォームは送信しない（入力内容はどこにも送られず、保存もしない）。
export const dynamic = 'force-dynamic';

const NOINDEX = 'noindex, nofollow, noarchive, nosnippet';

export function GET() {
  if (process.env.VERCEL_ENV === 'production') {
    return new Response('Not Found', {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'x-robots-tag': NOINDEX, 'cache-control': 'no-store' },
    });
  }
  return new Response(BUYMO_FC_MOCK_HTML, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'x-robots-tag': NOINDEX,
      'cache-control': 'no-store',
    },
  });
}
