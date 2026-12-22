/**
 * GET /api/cron/marketing（/api/cron/daily から毎日呼ばれる）
 * 買取集客：週次の下書き作成（月曜）・口コミ返信案・承認済みの予約公開/投稿。lib/marketing/run.ts
 * 認証：Authorization: Bearer <CRON_SECRET> または ?secret=<ALERT_CRON_SECRET>
 */
import { NextRequest, NextResponse, after } from 'next/server';
import { cronStopped } from '@/lib/cron-gate';
import { cronStart } from '@/lib/cron-start';
import { runMarketing } from '@/lib/marketing/run';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const alertSecret = process.env.ALERT_CRON_SECRET;
  const auth = req.headers.get('authorization');
  const provided = req.headers.get('x-alert-secret') ?? req.nextUrl.searchParams.get('secret');
  if (!((cronSecret && auth === `Bearer ${cronSecret}`) || (alertSecret && provided === alertSecret))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const stopped = cronStopped('marketing');
  if (stopped) return stopped;
  const forceWeekly = req.nextUrl.searchParams.get('weekly') === '1';
  let since: Date;
  try { since = await cronStart('marketing'); } catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 }); }
  // 文面づくりは時間がかかるため、応答を先に返して裏で最後まで行う（毎日のまとめ処理を待たせない）。?wait=1 なら終わるまで待つ
  if (req.nextUrl.searchParams.get('wait') === '1') return NextResponse.json(await runMarketing(new Date(), { forceWeekly, since }));
  after(async () => {
    const r = await runMarketing(new Date(), { forceWeekly, since });
    console.log('[marketing] ' + JSON.stringify(r));
  });
  return NextResponse.json({ ok: true, started: true });
}
