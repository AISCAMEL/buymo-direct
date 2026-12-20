import { BUYMO_FC_LP_HTML } from './lp-html';

// バイモFC（車買取FC加盟店募集）LP — 本番 https://buymo.me/lp/fc
// - 既存の /fc（app/fc/page.tsx）・/franchise とは別ページ。既存LP（/lp/kaitori・/lp/haisha）と同じく /lp/ 配下に置く。
// - サイト共通のヘッダー・フッター（app/layout.tsx）を通さないよう、ページではなくルートハンドラで単体のHTMLを返す。
// - フォームは /lp/fc/apply（同じディレクトリの apply/route.ts）に送る。
export const dynamic = 'force-static';

export function GET() {
  return new Response(BUYMO_FC_LP_HTML, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400',
    },
  });
}
