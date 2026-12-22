/**
 * GET /api/cron/step-mail
 *
 * ステップメール（申込 → 提示 → 契約 → 引渡し → 支払い）。毎日10時（日本時間）と、毎日の統合バッチ（17時）から呼ばれる。
 * 送信は9〜19時だけ。?dry=1 なら、送らずに対象の件数と「送らない理由」の件数だけを返す（個人情報は返さない）。
 * 認証：Authorization: Bearer <CRON_SECRET>、または x-alert-secret / ?secret=<ALERT_CRON_SECRET>
 */
import { NextRequest, NextResponse } from 'next/server';
import { cronStart } from '@/lib/cron-start';
import { liveDeps } from '@/lib/leads/pipeline';
import { runStepMail } from '@/lib/step-mail/engine';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const alertSecret = process.env.ALERT_CRON_SECRET;
  const auth = req.headers.get('authorization');
  const provided = req.headers.get('x-alert-secret') ?? req.nextUrl.searchParams.get('secret');
  const ok = (cronSecret && auth === `Bearer ${cronSecret}`) || (alertSecret && provided === alertSecret);
  if (!ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const deps = await liveDeps();
  try {
    const dry = req.nextUrl.searchParams.get('dry') === '1';
    if (!dry) await cronStart('step-mail'); // 初めて動いた日時を記録（それより前からの案件には送らない）
    return NextResponse.json(await runStepMail(deps, deps.step!, { dry }));
  } catch (e) {
    console.error('[step-mail] 定期処理に失敗:', e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false, error: 'ステップメールの処理に失敗しました' }, { status: 500 });
  }
}
