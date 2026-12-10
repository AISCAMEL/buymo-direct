import { NextResponse } from 'next/server';
import { valuate, logValuation } from '@/lib/valuation';
import { createClient } from '@/lib/supabase/server';

// 公開の無料査定エンドポイント（裏側で査定して結果を返す）。
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    maker?: string;
    model?: string;
    year?: number;
    mileageKm?: number;
    condition?: string;
    shaken?: string;
    accident?: string;
    color?: string;
    repair?: string;
    channel?: string;
  };

  const maker = String(body.maker ?? '').trim();
  const year = Number(body.year);
  const mileageKm = Number(body.mileageKm);
  const condition = String(body.condition ?? 'good');
  const shaken: 'valid' | 'none' | undefined =
    body.shaken === 'valid' || body.shaken === 'none' ? body.shaken : undefined;
  const accident: 'none' | 'repaired' | undefined =
    body.accident === 'repaired' || body.accident === 'none' ? body.accident : undefined;

  if (!maker || !Number.isFinite(year) || !Number.isFinite(mileageKm) || mileageKm < 0) {
    return NextResponse.json({ error: 'メーカー・年式・走行距離を確認してください' }, { status: 400 });
  }

  const input = {
    maker,
    model: body.model ? String(body.model).trim() : undefined,
    year,
    mileageKm,
    condition,
    shaken,
    accident,
    color: body.color ? String(body.color).trim().slice(0, 20) : undefined,
  };
  const result = await valuate(input);

  // ログイン中ならユーザー紐付け（任意）→ 履歴保存（ベストエフォート）
  let userId: string | null = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id ?? null;
  } catch {
    /* 未ログインでも可 */
  }
  // どこから来た査定か（決まった値だけ受け付ける）と、修復歴の回答（わからない も残す）
  const channel = body.channel === 'kaitori_lp' ? 'kaitori_lp' : null;
  const accidentLog = body.repair === 'unknown' ? 'unknown' : accident ?? null;
  const valuationId = await logValuation(input, result, userId, { accident: accidentLog, channel });

  return NextResponse.json({ ...result, valuationId });
}
