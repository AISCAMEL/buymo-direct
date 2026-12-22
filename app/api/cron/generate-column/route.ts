/**
 * GET/POST /api/cron/generate-column
 *
 * AIコラムを1本生成して公開する。/api/cron/daily から毎日呼ばれる想定（1日1本）。
 * 認証：Vercel Cron の Authorization: Bearer <CRON_SECRET> / x-alert-secret / ?secret=
 *       または管理者ログイン（手動生成用）。
 * 冪等：当日すでに生成済みならスキップ（force=1 で強制生成）。
 */
import { NextRequest, NextResponse } from 'next/server';
import { cronStopped } from '@/lib/cron-gate';
import { isAdminUser } from '@/lib/admin';
import { countTodayColumns } from '@/lib/columns-db';
import { generateAndSaveColumn } from '@/lib/column-generate';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

function bySecret(req: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  const alertSecret = process.env.ALERT_CRON_SECRET;
  const authHeader = req.headers.get('authorization');
  const provided = req.headers.get('x-alert-secret') ?? req.nextUrl.searchParams.get('secret');
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) return true;
  return !!alertSecret && provided === alertSecret;
}

async function handle(req: NextRequest) {
  // 管理者による手動実行も許可
  if (!bySecret(req) && !(await isAdminUser())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  // 秘密鍵での呼び出し（定期処理）だけを止める。管理者が画面から動かすのは今まで通り
  const stopped = bySecret(req) ? cronStopped('generate-column') : null;
  if (stopped) return stopped;

  const force = req.nextUrl.searchParams.get('force') === '1';
  if (!force) {
    const today = await countTodayColumns();
    if (today > 0) {
      return NextResponse.json({ ok: true, skipped: true, reason: '本日はすでに生成済みです', today });
    }
  }

  const result = await generateAndSaveColumn();
  const status = result.ok ? 200 : 500;
  return NextResponse.json(result, { status });
}

export async function GET(req: NextRequest) {
  return handle(req);
}
export async function POST(req: NextRequest) {
  return handle(req);
}
