import { NextResponse } from 'next/server';

// 広告・解析タグの設定（LPの /lp/track.js が読む）。秘密の値ではない（ブラウザに出る測定ID）。
// Vercel の環境変数で設定する：
//   NEXT_PUBLIC_GA4_ID            … GA4 の測定ID（G-XXXXXXX）
//   NEXT_PUBLIC_GADS_ID           … Google 広告のタグID（AW-XXXXXXXXX）
//   NEXT_PUBLIC_GADS_LEAD_LABEL   … 申込のコンバージョンラベル
//   NEXT_PUBLIC_GADS_TEL_LABEL    … 電話タップのコンバージョンラベル（任意）
//   NEXT_PUBLIC_GADS_LINE_LABEL   … LINEタップのコンバージョンラベル（任意）
//   NEXT_PUBLIC_META_PIXEL_ID     … Meta ピクセルID
export const dynamic = 'force-dynamic';

export function GET() {
  const v = (k: string) => process.env[k]?.trim() || null;
  return NextResponse.json(
    {
      ga4: v('NEXT_PUBLIC_GA4_ID'),
      ads: v('NEXT_PUBLIC_GADS_ID'),
      adsLead: v('NEXT_PUBLIC_GADS_LEAD_LABEL'),
      adsTel: v('NEXT_PUBLIC_GADS_TEL_LABEL'),
      adsLine: v('NEXT_PUBLIC_GADS_LINE_LABEL'),
      pixel: v('NEXT_PUBLIC_META_PIXEL_ID'),
    },
    { headers: { 'Cache-Control': 'public, s-maxage=300' } },
  );
}
