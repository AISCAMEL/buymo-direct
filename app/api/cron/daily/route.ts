/**
 * GET /api/cron/daily
 *
 * 日次の定期バッチをまとめて実行する統合エンドポイント。
 * Vercel Hobby プランは Cron を「1日1回・少数」に制限しているため、
 * 個別の定期処理（保存検索アラート・見学前日リマインド・買取オファー・
 * パーツオークション確定）を本エンドポイントから順に呼び出す。
 *
 * 認証：Vercel Cron の Authorization: Bearer <CRON_SECRET>、
 *       または x-alert-secret / ?secret=<ALERT_CRON_SECRET>
 */
import { NextRequest, NextResponse } from 'next/server';
import { CRON_JOBS, cronJobEnabled, type CronJobId } from '@/lib/cron-gate';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

// 動かすのは lib/cron-gate.ts で「動かす」になっている処理だけ（初めはステップメールだけ）。
const TASKS: { job: CronJobId; query?: string }[] = [
  { job: 'alert-check' },
  { job: 'appointment-reminders' },
  { job: 'lead-campaign' },
  { job: 'parts-auction-close' },
  { job: 'parts-watch-remind' },
  { job: 'monitor' }, // AI監視：キューを点検し最新結果を記録
  { job: 'listing-check' }, // AI出品監視：連絡先の伏せ字・極端な価格の非公開・出品者への確認依頼
  { job: 'inquiries' }, // 申込の一元管理：送信失敗の再送
  { job: 'seller-journey' }, // 査定提示〜出品：出品期限・保証の選択期限・出品中のリマインダー
  { job: 'marketing' }, // 買取集客：週次の下書き（月曜）・口コミ返信案・承認済みの予約公開/投稿
  { job: 'carmel-sync', query: '?scope=live&dry=0' }, // 車買取の申込 → カーメルの買取査定：取り込めていない分の再送
  { job: 'step-mail' }, // ステップメール：朝の定期処理で送りきれなかった分・その日に段階へ入った分（送信は9〜19時だけ）
  { job: 'generate-column' }, // AIコラムを1日1本自動生成・公開（時間がかかるので最後）
];

export async function GET(req: NextRequest) {
  const alertSecret = process.env.ALERT_CRON_SECRET;
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get('authorization');
  const provided = req.headers.get('x-alert-secret') ?? req.nextUrl.searchParams.get('secret');
  const ok = (cronSecret && authHeader === `Bearer ${cronSecret}`) || (alertSecret && provided === alertSecret);
  if (!ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const origin = req.nextUrl.origin;
  // 各サブタスクを同じ認証で順次呼び出す（1件の失敗で全体を止めない）。
  const headers: Record<string, string> = {};
  if (cronSecret) headers['authorization'] = `Bearer ${cronSecret}`;
  else if (alertSecret) headers['x-alert-secret'] = alertSecret;

  const results: Record<string, unknown> = {};
  const tasks = TASKS.filter((t) => cronJobEnabled(t.job));
  for (const { job, query } of tasks) {
    const path = `${CRON_JOBS[job].path}${query ?? ''}`;
    try {
      const res = await fetch(`${origin}${path}`, { headers, cache: 'no-store' });
      results[path] = { status: res.status, body: await res.json().catch(() => null) };
    } catch (e) {
      results[path] = { error: e instanceof Error ? e.message : 'failed' };
    }
  }

  return NextResponse.json({ ok: true, ran: tasks.length, stopped: TASKS.filter((t) => !tasks.includes(t)).map((t) => t.job), results });
}
