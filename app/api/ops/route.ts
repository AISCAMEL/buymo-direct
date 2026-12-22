import { NextResponse } from 'next/server';
import { adminContext, logAdminAction } from '@/lib/admin';
import { syncInquiryStatus } from '@/lib/leads/pipeline';
import { OMAKASE_TO_LEAD } from '@/lib/leads/source-status';
import type { Application, OmakaseStatus } from '@/lib/ops-core/types';
import { ADMIN_METHODS } from '@/lib/ops-core/rpc';
import { liveAllowed, liveCtx } from '@/lib/ops-core/live';
import { SupabaseCoreStore } from '@/lib/ops-core/supabase-store';

export const dynamic = 'force-dynamic';
const READ_ONLY = new Set(['snapshot', 'ledgerCsv', 'journalCsv']);

// 運営画面の操作（管理者だけ・本番だけ）。Preview は本番DBを共有しているため書き込まない。
export async function POST(req: Request) {
  const admin = await adminContext();
  if (!admin) return NextResponse.json({ ok: false, error: '管理者としてログインしてください' }, { status: 401 });
  if (!liveAllowed()) return NextResponse.json({ ok: false, error: 'この環境では本番データを操作しません。テストモードの画面で確認してください。' }, { status: 403 });
  if (!(await new SupabaseCoreStore().ready())) return NextResponse.json({ ok: false, error: 'データベースの更新（運営データの表）がまだ適用されていません。' }, { status: 503 });

  const body = (await req.json().catch(() => ({}))) as { method?: string; args?: Record<string, unknown> };
  const method = typeof body.method === 'string' ? body.method : '';
  const fn = Object.prototype.hasOwnProperty.call(ADMIN_METHODS, method) ? ADMIN_METHODS[method] : null;
  if (!fn) return NextResponse.json({ ok: false, error: 'この操作はありません' }, { status: 400 });
  const args = body.args && typeof body.args === 'object' ? body.args : {};
  try {
    const result = await fn(liveCtx('運営'), args);
    // おまかせ出品の状態を、受付一覧にも反映する（未対応の督促を止める）
    if (method === 'setApplicationStatus') {
      const app = result as Application;
      if (app.kind === 'omakase') await syncInquiryStatus('ops_applications', app.id, OMAKASE_TO_LEAD[app.status as OmakaseStatus]);
    }
    if (!READ_ONLY.has(method)) {
      await logAdminAction(admin, `ops.${method}`, 'ops', typeof args.id === 'string' ? args.id : method).catch(() => {});
    }
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : '処理できませんでした' }, { status: 400 });
  }
}
