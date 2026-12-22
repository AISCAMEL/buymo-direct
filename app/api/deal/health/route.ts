/**
 * GET /api/deal/health
 * 専用画面とステップメールの準備の状態（はい・いいえと設定だけ。値・個人情報は返さない）と、メモリの中だけの自己点検の結果。
 */
import { NextResponse } from 'next/server';
import { SupabaseStore } from '@/lib/leads/store';
import { contractsReady } from '@/lib/contracts/service';
import { isEmailConfigured, opsEmail } from '@/lib/email';
import { dealSecret } from '@/lib/deal/service';
import { liveConfig } from '@/lib/step-mail/live';
import { inSendWindow } from '@/lib/step-mail/core';
import { CRON_JOB_IDS, cronJobEnabled } from '@/lib/cron-gate';
import { readCronStart } from '@/lib/cron-start';
import { runStepSelfTest } from '@/lib/step-mail/selftest';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [tables, contracts, config, selftest, cronStarted] = await Promise.all([new SupabaseStore().ready(), contractsReady().catch(() => false), liveConfig(), runStepSelfTest(), readCronStart().then((d) => d?.toISOString() ?? null).catch(() => 'error')]);
  return NextResponse.json({
    ok: selftest.ok,
    tables, contracts, link_secret: !!dealSecret(), email: isEmailConfigured(), ops_email: !!opsEmail(),
    cron_secret: !!process.env.CRON_SECRET, alert_cron_secret: !!process.env.ALERT_CRON_SECRET,
    /** 秘密鍵を入れたときに動く定期処理（ほかは止めてある） */
    cron_enabled: CRON_JOB_IDS.filter((id) => cronJobEnabled(id)),
    /** ステップメールの定期処理が初めて動いた日時（null＝まだ一度も動いていない） */
    cron_started_at: cronStarted,
    step_mail: { on: config.on, reason: config.reason, since: config.since, daily_cap: config.cap, in_send_window: inSendWindow(new Date()) },
    selftest,
  }, { headers: { 'Cache-Control': 'no-store' } });
}
