// 車買取の申込 → カーメルシステム（本部「買取査定」）への一括送信・確認。
//
// GET /api/integrations/carmel/sync?scope=backfill|live|all&dry=1（既定は dry-run）[&id=<受付ID>]
// 使えるのは、cron の認証（CRON_SECRET / ALERT_CRON_SECRET）か、管理者でログイン中のときだけ（それ以外は 401）。
//   dry-run：何も登録せず、件数だけを返す（個人情報は返さない）
//     total・カーメルに取り込み済み（existing）・新しく入る件数（wouldCreate）・確認キー不一致（invalid）・
//     このサイトの中で同じ電話番号が複数ある件数・カーメルの既存の依頼と電話番号が同じ件数・テスト申込の件数・状態別の件数
//     と、実行用の確認コード（confirm）を返す。
//   実行（dry=0）：dry-run で返した confirm を付ける（対象の組が変わっていたら受け付けない＝必ず dry-run を見てから実行）
//     か、cron の認証。カーメル側は受付IDから決まる id で登録するので何度実行しても二重にならない。
//   毎日の cron（/api/cron/daily）から scope=live&dry=0 で呼び、連携開始後に取り込めていない分を再送する。
import { NextRequest, NextResponse } from 'next/server';
import { cronStopped } from '@/lib/cron-gate';
import { createServiceClient } from '@/lib/supabase/service';
import { isAdminUser } from '@/lib/admin';
import { CARMEL_LIVE_FROM, listForCarmel, pushChunks, syncConfirmCode, type Scope } from '@/lib/carmel-buyback';
import { normPhone } from '@/lib/leads/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const cron = process.env.CRON_SECRET, alert = process.env.ALERT_CRON_SECRET;
  const isCron = !!((cron && req.headers.get('authorization') === `Bearer ${cron}`) || (alert && (req.headers.get('x-alert-secret') ?? sp.get('secret')) === alert));
  if (!isCron && !(await isAdminUser())) return NextResponse.json({ error: '管理者のログインが必要です' }, { status: 401 });
  // 秘密鍵での呼び出し（定期処理）だけを止める。管理者が画面から動かすのは今まで通り
  const stopped = isCron ? cronStopped('carmel-sync') : null;
  if (stopped) return stopped;

  const scope: Scope = sp.get('scope') === 'live' ? 'live' : sp.get('scope') === 'backfill' ? 'backfill' : 'all';
  const dry = sp.get('dry') !== '0';
  const idParam = sp.get('id');
  const id = idParam && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idParam) ? idParam.toLowerCase() : null;
  if (idParam && !id) return NextResponse.json({ error: 'id の形が正しくありません' }, { status: 400 });

  let rows: Awaited<ReturnType<typeof listForCarmel>>;
  try { rows = await listForCarmel(createServiceClient(), { scope, id, sinceDays: isCron && scope === 'live' ? 30 : undefined }); }
  catch (e) { return NextResponse.json({ error: `申込を読めませんでした：${e instanceof Error ? e.message : e}` }, { status: 500 }); }
  // 1回に送るのは500件まで（それ以上は page=1,2… で続ける）
  const PAGE = 500;
  const pageNo = Math.max(0, Math.floor(Number(sp.get('page')) || 0));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const ids = rows.slice(pageNo * PAGE, pageNo * PAGE + PAGE).map((r) => r.id);
  const confirm = syncConfirmCode(`${scope}:${id ?? ''}:${pageNo}`, ids);

  if (!dry && !isCron && (!confirm || sp.get('confirm') !== confirm)) {
    return NextResponse.json({ error: '先に dry-run（dry=1）で件数を確認し、返された confirm を付けて実行してください（対象が変わったときは確認し直し）' }, { status: 403 });
  }

  const mode = scope === 'backfill' ? 'backfill' : 'live';
  const carmel = ids.length ? await pushChunks(ids, { dryRun: dry, mode }) : { ok: true, errors: [] as string[] };

  // このサイトの中の重複（同じ電話番号の申込が複数）と状態別の件数（個人情報は返さない）
  const byPhone = new Map<string, number>();
  for (const r of rows) { const p = normPhone(r.contact_phone); if (p) byPhone.set(p, (byPhone.get(p) ?? 0) + 1); }
  const dupGroups = [...byPhone.values()].filter((c) => c > 1);
  const byStatus: Record<string, number> = {};
  for (const r of rows) byStatus[r.status ?? '—'] = (byStatus[r.status ?? '—'] ?? 0) + 1;

  const result = {
    ok: carmel.ok, dryRun: dry, scope, liveFrom: CARMEL_LIVE_FROM,
    total: rows.length, page: pageNo, pages, inThisPage: ids.length,
    oldest: rows.at(-1)?.created_at ?? null, newest: rows[0]?.created_at ?? null,
    byStatus,
    samePhoneInBuymo: { groups: dupGroups.length, rows: dupGroups.reduce((a, b) => a + b, 0) },
    carmel,
    ...(dry ? { confirm, next: ids.length ? `scope=${scope}${id ? `&id=${id}` : ''}&page=${pageNo}&dry=0&confirm=${confirm}` : null } : {}),
  };
  if (!dry) console.log(`[carmel] 一括送信（${scope}${isCron ? '・cron' : ''}）：対象${ids.length} 新規${'created' in carmel ? carmel.created ?? 0 : 0}`, carmel.ok ? '' : carmel.errors);
  return NextResponse.json(result, { status: carmel.ok ? 200 : 502, headers: { 'cache-control': 'no-store' } });
}
