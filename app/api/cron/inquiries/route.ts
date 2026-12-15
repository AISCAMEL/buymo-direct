/**
 * GET /api/cron/inquiries
 *
 * 申込の一元管理：送信の再送（失敗したもの）。毎日の cron（/api/cron/daily）と、平日朝の kaitori-remind から呼ばれる。
 * - 申込テーブル（inquiries）があれば：再送の時刻が来た送信を処理（?followups=1 で後追いも）
 * - まだ無ければ：audit_logs に残した送信失敗を再送
 * 認証：Authorization: Bearer <CRON_SECRET>、または ?secret=<ALERT_CRON_SECRET>
 */
import { NextRequest, NextResponse } from 'next/server';
import { liveDeps, processDue, runFollowups } from '@/lib/leads/pipeline';
import { retryAuditFailures } from '@/lib/leads/audit';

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
  const deps = await liveDeps();
  if (await deps.store.ready()) {
    const r = req.nextUrl.searchParams.get('followups') === '1' ? await runFollowups(deps) : { ready: true, due: await processDue(deps, 100) };
    // 申込に紐づかない送信（査定提示〜出品のお知らせ）の失敗は audit_logs に残るので、こちらも再送する
    const audit = await retryAuditFailures(deps);
    return NextResponse.json({ ok: true, mode: 'inquiries', ...r, audit });
  }
  const r = await retryAuditFailures(deps);
  return NextResponse.json({ ok: true, mode: 'audit_logs', ...r });
}
