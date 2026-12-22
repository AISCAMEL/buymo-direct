/**
 * GET /api/cron/seller-journey
 *
 * 査定提示〜出品：出品期限の到来・買取保証を使うか決める期限の経過・出品中のリマインダー（同じものは1回だけ）。
 * 毎日の cron（/api/cron/daily）から呼ばれる。表（seller_journeys）がまだ無ければ何もしない。
 * 認証：Authorization: Bearer <CRON_SECRET>、または ?secret=<ALERT_CRON_SECRET>
 */
import { NextRequest, NextResponse } from 'next/server';
import { cronStopped } from '@/lib/cron-gate';
import { liveCtx } from '@/lib/seller-journey/live';
import { cronStart } from '@/lib/cron-start';
import { tick } from '@/lib/seller-journey/service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

function cronAuthorized(req: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  const alertSecret = process.env.ALERT_CRON_SECRET;
  const auth = req.headers.get('authorization');
  const provided = req.headers.get('x-alert-secret') ?? req.nextUrl.searchParams.get('secret');
  return !!((cronSecret && auth === `Bearer ${cronSecret}`) || (alertSecret && provided === alertSecret));
}

export async function GET(req: NextRequest) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const stopped = cronStopped('seller-journey');
  if (stopped) return stopped;
  const c = await liveCtx();
  if (!(await c.repo.ready())) return NextResponse.json({ ok: true, ready: false });
  let since: Date;
  try { since = await cronStart('seller-journey'); } catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 }); }
  return NextResponse.json({ ok: true, ready: true, ...(await tick(c, undefined, since)) });
}
