/**
 * GET /api/lead-campaign
 *
 * リードへステップメールを段階送信するバッチ。Vercel Cron から毎日実行。
 * - 掲載店（dealer_listing）/ FC加盟店（dealer_franchise）: 申込1・3・7・14日後。
 *   担当対応済み（status が new 以外）・見送り・加盟済みでは送らない。
 *   段取り（lib/lead-pipeline.ts）で②以降へ進んだ・連絡つかず・見送りの申込も送らない（campaignBlockedByPipeline）。
 * - 無料登録（スキル/プロ）: 登録1か月後〜1年にかけて最大4回。買取加盟に変わったら自動停止。
 * 送信に失敗（メール未設定含む）した場合は offers_sent を進めない（次回再送）。
 *
 * 認証（いずれか）: Authorization: Bearer <CRON_SECRET> / x-alert-secret / ?secret=<ALERT_CRON_SECRET>
 */
import { NextRequest, NextResponse } from 'next/server';
import { cronStopped } from '@/lib/cron-gate';
import { createServiceClient } from '@/lib/supabase/service';
import { cronStart } from '@/lib/cron-start';
import { createNotification } from '@/lib/notifications';
import { sendEmail, emailLayout } from '@/lib/email';
import {
  ALL_CAMPAIGN_WISHES,
  campaignPlanForWish,
  dueStepIndex,
  isPlanComplete,
} from '@/lib/lead-campaign';
import { campaignBlockedByPipeline } from '@/lib/lead-pipeline';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://buymo.me').replace(/\/$/, '');

type Lead = {
  id: string;
  user_id: string | null;
  email: string | null;
  name: string | null;
  business_type_wish: string | null;
  status: string | null;
  created_at: string;
  offers_sent: number;
  // 段取りの列（マイグレーション 20240812 以降。無い環境では undefined）
  stage?: string | null;
  side_state?: string | null;
  records?: unknown;
};

export async function GET(req: NextRequest) {
  const alertSecret = process.env.ALERT_CRON_SECRET;
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get('authorization');
  const provided = req.headers.get('x-alert-secret') ?? req.nextUrl.searchParams.get('secret');
  const ok = (cronSecret && authHeader === `Bearer ${cronSecret}`) || (alertSecret && provided === alertSecret);
  if (!ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const off = cronStopped('lead-campaign');
  if (off) return off;

  let svc: ReturnType<typeof createServiceClient>;
  try {
    svc = createServiceClient();
  } catch {
    return NextResponse.json({ error: 'Service client not configured' }, { status: 500 });
  }

  const { data, error } = await svc
    .from('dealer_leads')
    .select('*') // 段取りの列（stage・side_state・records）は、マイグレーション前の環境では無いため * で取る
    .eq('campaign_status', 'active')
    .in('business_type_wish', ALL_CAMPAIGN_WISHES)
    .limit(500);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const leads = (data ?? []) as Lead[];

  // 変換判定の下準備：リードに紐づくユーザーのうち、買取加盟に変わった人を特定。
  const userIds = [...new Set(leads.map((l) => l.user_id).filter(Boolean))] as string[];
  const buybackUsers = new Set<string>();
  if (userIds.length > 0) {
    const { data: profs } = await svc.from('profiles').select('id, business_kind').in('id', userIds);
    (profs ?? []).forEach((p: { id: string; business_kind: string | null }) => {
      if (p.business_kind === 'buyback') buybackUsers.add(p.id);
    });
    const { data: apps } = await svc.from('franchise_applications').select('user_id').in('user_id', userIds);
    (apps ?? []).forEach((a: { user_id: string | null }) => a.user_id && buybackUsers.add(a.user_id));
  }

  // 定期処理を動かし始める前に送る日が来ていた回は送らない（過去の申込へまとめて送らないため）
  let since: Date;
  try { since = await cronStart('lead-campaign'); } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }

  const now = Date.now();
  let sent = 0;
  let converted = 0;
  let done = 0;
  let failed = 0;
  let stopped = 0;

  for (const lead of leads) {
    // 買取加盟に変わっていたら停止
    if (lead.user_id && buybackUsers.has(lead.user_id)) {
      await svc.from('dealer_leads').update({ campaign_status: 'converted', updated_at: new Date().toISOString() }).eq('id', lead.id);
      converted++;
      continue;
    }

    const plan = campaignPlanForWish(lead.business_type_wish);
    if (!plan) continue;

    // 掲載店/FCは担当対応済み・見送り・加盟済みでステップを止める
    if (plan.stopWhenHandled && campaignBlockedByPipeline(lead)) {
      await svc.from('dealer_leads').update({ campaign_status: lead.status === 'converted' ? 'converted' : 'stopped', updated_at: new Date().toISOString() }).eq('id', lead.id);
      stopped++;
      continue;
    }

    const idx = dueStepIndex(plan, lead.created_at, lead.offers_sent, now, since.getTime());
    if (idx === null) {
      // 送信すべき時期でない、または全て送信済み
      if (isPlanComplete(plan, lead.offers_sent)) {
        await svc.from('dealer_leads').update({ campaign_status: 'done', updated_at: new Date().toISOString() }).eq('id', lead.id);
        done++;
      }
      continue;
    }

    const step = plan.steps[idx];
    if (!step || !lead.email) continue;

    const cta = `${SITE_URL}${step.ctaPath}`;
    const bodyHtml =
      step.body.map((p) => `<p style="margin:0 0 12px;line-height:1.7">${p}</p>`).join('') +
      `<p style="margin:20px 0"><a href="${cta}" style="display:inline-block;background:#0F766E;color:#fff;padding:12px 20px;border-radius:8px;font-weight:bold;text-decoration:none">${step.ctaLabel}</a></p>` +
      `<p style="margin:16px 0 0;font-size:12px;color:#94a3b8">配信停止をご希望の場合はお手数ですがご返信ください。</p>`;

    try {
      const mail = await sendEmail({
        to: lead.email,
        subject: step.subject,
        html: emailLayout(step.heading, bodyHtml),
      });
      if (!mail.ok) {
        // 未設定・送信失敗では進捗を進めない（設定後に次回cronで再送される）
        console.error('[lead-campaign] send failed', { leadId: lead.id, track: plan.track, skipped: mail.skipped, error: mail.error });
        failed++;
        continue;
      }
      if (lead.user_id) {
        await createNotification(lead.user_id, 'system', step.heading, step.body[0], step.ctaPath);
      }
      const nextSent = idx + 1;
      await svc
        .from('dealer_leads')
        .update({
          offers_sent: nextSent,
          last_offer_at: new Date().toISOString(),
          campaign_status: isPlanComplete(plan, nextSent) ? 'done' : 'active',
          updated_at: new Date().toISOString(),
        })
        .eq('id', lead.id);
      sent++;
    } catch (e) {
      console.error('[lead-campaign] step failed', { leadId: lead.id, error: e instanceof Error ? e.message : String(e) });
      failed++;
    }
  }

  return NextResponse.json({ ok: true, sent, converted, done, stopped, failed, scanned: leads.length });
}
