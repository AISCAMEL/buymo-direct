/**
 * GET /api/cron/kaitori-remind
 *
 * 未対応リマインド（翌営業日の朝）。平日 9:00（日本時間）に Vercel Cron から呼ばれる。
 * 前の営業日までに受け付けて、まだ「受付中（pending）」のままの車買取申込を #車買取 に通知する。
 * 営業日でない日（土日・祝日・年末年始）は何もしない（休み明けの朝にまとめて通知）。
 * Slack の Webhook（SLACK_KAITORI_WEBHOOK_URL）が無いときは、運営の通知先メール（OPS_EMAIL）に送る。
 *
 * 認証：Vercel Cron の Authorization: Bearer <CRON_SECRET>、または ?secret=<ALERT_CRON_SECRET>。
 * 動作確認：?dry=1 を付けると送らずに対象だけ返す（同じ認証が必要）。
 */
import { NextRequest, NextResponse } from 'next/server';
import { cronStopped } from '@/lib/cron-gate';
import { createServiceClient } from '@/lib/supabase/service';
import { isBusinessDay, jstParts, postSlack, reminderBlocks, slackWebhookUrl, type PendingRow } from '@/lib/kaitori-lead';
import { emailLayout, opsEmail, sendEmail } from '@/lib/email';
import { liveDeps, runFollowups } from '@/lib/leads/pipeline';
import { cronStart } from '@/lib/cron-start';
import { retryAuditFailures } from '@/lib/leads/audit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const alertSecret = process.env.ALERT_CRON_SECRET;
  const auth = req.headers.get('authorization');
  const provided = req.headers.get('x-alert-secret') ?? req.nextUrl.searchParams.get('secret');
  const ok = (cronSecret && auth === `Bearer ${cronSecret}`) || (alertSecret && provided === alertSecret);
  if (!ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const stopped = cronStopped('kaitori-remind');
  if (stopped) return stopped;

  const dry = req.nextUrl.searchParams.get('dry') === '1';
  const force = req.nextUrl.searchParams.get('force') === '1';

  // 申込の一元管理（inquiries）があれば、そちらで全入口の後追いを行う（未対応・止まっている・返信待ち・申込者への声かけ）
  if (!dry) {
    const deps = await liveDeps();
    let since: Date;
    try { since = await cronStart('kaitori-remind'); } catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 }); }
    if (await deps.store.ready()) return NextResponse.json({ ok: true, mode: 'inquiries', ...(await runFollowups(deps, since)) });
    // まだ無いあいだは、送信失敗の再送（audit_logs）をしてから従来のリマインド
    await retryAuditFailures(deps, since).catch((e) => console.error('[kaitori-remind] 再送に失敗:', e));
  }
  if (!force && !isBusinessDay()) return NextResponse.json({ ok: true, skipped: 'holiday', date: jstParts().date });

  const { startUtc } = jstParts();
  const { data, error } = await createServiceClient()
    .from('appraisal_requests')
    .select('id, created_at, contact_name, contact_phone, maker, model, year, source')
    .eq('status', 'pending')
    .lt('created_at', startUtc.toISOString())
    .order('created_at', { ascending: true })
    .limit(100);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  const rows = (data ?? []) as PendingRow[];
  if (!rows.length) return NextResponse.json({ ok: true, pending: 0 });

  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://buymo.me').replace(/\/$/, '');
  const msg = reminderBlocks(rows, `${site}/admin/appraisals`);
  if (dry) return NextResponse.json({ ok: true, dry: true, pending: rows.length, via: slackWebhookUrl() ? 'slack' : 'email', text: msg.text });

  if (slackWebhookUrl()) {
    const r = await postSlack(msg);
    if (r.ok) return NextResponse.json({ ok: true, pending: rows.length, via: 'slack' });
    console.error('[kaitori-remind] Slack 通知に失敗:', r.error);
  }
  const ops = opsEmail();
  if (!ops) return NextResponse.json({ ok: false, pending: rows.length, error: '通知先がありません（SLACK_KAITORI_WEBHOOK_URL・OPS_EMAIL）' });
  const list = rows.slice(0, 50).map((r) => `<li>${new Date(r.created_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}　${r.contact_name ?? '—'} 様　${r.contact_phone ?? ''}　${[r.maker, r.model, r.year ? `${r.year}年` : ''].filter(Boolean).join(' ')}</li>`).join('');
  const e = await sendEmail({
    to: ops,
    subject: `【BUYMO】未対応の車買取申込が ${rows.length} 件あります`,
    html: emailLayout('未対応の車買取申込', `<p>前の営業日までの受付で、まだ「受付中」のままの申込です。</p><ul>${list}</ul><p><a href="${site}/admin/appraisals">管理画面の査定依頼で対応する</a></p>`),
  });
  return NextResponse.json({ ok: e.ok, pending: rows.length, via: 'email', error: e.error });
}
