// カーメルシステム（本部「買取査定」）が、取り込む申込の中身を受け取る口（サーバー間専用）。
// POST { items: [{ id, token }] }（最大100件）→ 確認キー（lib/carmel-buyback.ts carmelToken）が合う申込だけ返す。
// 確認キーは受付IDごとに違い、このサイトの鍵でしか作れないので、受付IDを知っていても中身は取れない。
import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { CARMEL_SOURCES, toCarmelLead, verifyCarmelToken } from '@/lib/carmel-buyback';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { items?: { id?: unknown; token?: unknown }[] };
  const items = Array.isArray(body.items) ? body.items.slice(0, 100) : [];
  const ids = [...new Set(items.filter((i) => verifyCarmelToken(i?.id, i?.token)).map((i) => String(i.id).toLowerCase()))];
  if (!items.length) return NextResponse.json({ error: 'items required' }, { status: 400 });
  if (!ids.length) return NextResponse.json({ leads: [], invalid: items.length }, { headers: { 'cache-control': 'no-store' } });
  try {
    const svc = createServiceClient();
    const { data, error } = await svc.from('appraisal_requests').select('*').in('id', ids).in('source', [...CARMEL_SOURCES]);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Record<string, unknown>[];
    // 査定の中央値・内訳（査定履歴）。列や表が無くても申込は返す
    const vids = [...new Set(rows.map((r) => r.valuation_id).filter((v): v is string => typeof v === 'string'))];
    const vals = new Map<string, { price_est?: unknown; reasoning?: unknown }>();
    if (vids.length) {
      const { data: vs } = await svc.from('valuations').select('id, price_est, reasoning').in('id', vids);
      for (const v of (vs ?? []) as { id: string; price_est?: unknown; reasoning?: unknown }[]) vals.set(v.id, v);
    }
    const leads = rows.map((r) => toCarmelLead(r, typeof r.valuation_id === 'string' ? vals.get(r.valuation_id) : null));
    return NextResponse.json({ leads, invalid: items.length - leads.length }, { headers: { 'cache-control': 'no-store' } });
  } catch (e) {
    console.error('[carmel] 申込の中身を返せませんでした:', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}
