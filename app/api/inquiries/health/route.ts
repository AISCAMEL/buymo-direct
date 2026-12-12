/**
 * GET /api/inquiries/health
 * 申込の一元管理の接続状態（はい・いいえだけ。値や個人情報は返さない）。
 */
import { NextResponse } from 'next/server';
import { SupabaseStore } from '@/lib/leads/store';
import { liveTransport } from '@/lib/leads/transport';

export const dynamic = 'force-dynamic';

export async function GET() {
  const tx = liveTransport;
  return NextResponse.json({
    ok: true,
    tables: await new SupabaseStore().ready(),
    autoreply_email: !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
    ops_email: !!tx.opsEmail(),
    slack: tx.slackConfigured(),
    board: tx.gasConfigured(),
    line: !!process.env.LINE_MESSAGING_ACCESS_TOKEN,
  });
}
