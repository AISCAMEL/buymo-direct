import { NextResponse, after } from 'next/server';
import { valuateHybrid, logValuation } from '@/lib/valuation';
import { createClient } from '@/lib/supabase/server';

// 公開の無料査定エンドポイント（裏側で査定して結果を返す）。
// 価格表の計算を土台に、相場とズレやすい車だけ相場情報で補正する（lib/valuation-ai.ts）。
// 補正が間に合わなければ価格表の金額で返し、調査は after() で最後まで続けて次回から使う。
export const maxDuration = 60;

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
    makerLabel?: string;
    modelCustom?: boolean;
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
  const out = await valuateHybrid(input, {
    makerLabel: body.makerLabel ? String(body.makerLabel).trim().slice(0, 40) : undefined,
    modelCustom: body.modelCustom === true,
  });
  const result = out.result;
  if (out.background) after(() => out.background);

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
  // 履歴には相場補正の状況も残す（管理画面の査定履歴で確認できる）
  const c = out.correction;
  const corrNote = c.applied
    ? `相場補正（${c.status === 'cached' ? '保存済み' : '調査'}・${c.reason}）：相場 ${Math.round((c.marketMid ?? 0) / 10000)}万円／価格表 ${Math.round(c.tableRetail / 10000)}万円`
    : `価格表（${c.status === 'pending' ? '補正が間に合わず' : c.status === 'error' ? '補正に失敗' : c.reason}）`;
  const valuationId = await logValuation(input, { ...result, reasoning: [corrNote, result.reasoning].filter(Boolean).join(' ') }, userId, { accident: accidentLog, channel });

  return NextResponse.json({ ...result, valuationId });
}
