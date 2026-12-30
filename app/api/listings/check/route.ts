// POST /api/listings/check
// 出品前のAIチェック。フォームの入力内容を受け取り、見つかったことを返す（保存はしない）。
// polish: true のときは説明文の表記をAIで整えた案も返す（事実は変えない）。
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { checkListing, medianFor, type CheckInput, type MarketRow } from '@/lib/listing-check';
import { withTimeout } from '@/lib/with-timeout';
import { generateWithClaude, isAiEnabled } from '@/lib/ai';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 30;

const POLISH_SYSTEM = `あなたは中古車の個人売買サイトの編集者です。出品者が書いた説明文の「表記」だけを整えます。
守ること：
- 価格・走行距離・年式・修復歴・車検・装備などの事実は一字も変えない。足さない、消さない。
- 誤字脱字、読みにくい句読点、言い過ぎの表現（絶対・最安値・新車同様など）だけを直す。
- 電話番号・メール・LINE・URLは「（連絡先はメッセージでお願いします）」に置き換える。
- 丁寧で落ち着いた文体。見出しや絵文字は使わない。
- 直した説明文だけを出力する。前置きや解説は書かない。`;

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'ログインしてください' }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as CheckInput & { id?: string; polish?: boolean };

  const { data: rows } = await supabase
    .from('listings')
    .select('id, maker, model, price')
    .eq('status', 'active')
    .eq('maker', body.maker ?? '')
    .limit(500);
  const marketMedian = medianFor((rows ?? []) as (MarketRow & { id: string })[], body.maker, body.model, body.id);

  const findings = checkListing(body, { marketMedian });

  let polished: string | null = null;
  if (body.polish && body.description && body.description.trim().length >= 10 && isAiEnabled()) {
    // 文章の案は間に合うときだけ。遅いときも点検の結果は必ず返す（出品の保存を待たせない）
    try {
      const out = (await withTimeout(() => generateWithClaude(body.description!, POLISH_SYSTEM, undefined, 1200), 10_000, 'polish timeout')).trim();
      if (out && out !== body.description.trim()) polished = out;
    } catch {
      polished = null;
    }
  }

  return NextResponse.json({ findings, marketMedian, polished });
}
