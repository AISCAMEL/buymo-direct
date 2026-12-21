import { NextRequest, NextResponse } from 'next/server';
import { isAdminUser } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { kycReference } from '@/lib/kyc-score';

export const dynamic = 'force-dynamic';

/**
 * POST /api/kyc/auto-score — 本人確認の審査に使う参考情報を返す（管理者専用）。
 * 書類の中身は読んでいないので、承認・却下はしない。状態も書き換えない。
 */
export async function POST(req: NextRequest) {
  if (!(await isAdminUser())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { kyc_id } = (await req.json().catch(() => ({}))) as { kyc_id?: string };
  if (!kyc_id) return NextResponse.json({ error: 'kyc_id is required' }, { status: 400 });

  const service = createServiceClient();
  const { data: doc } = await service.from('kyc_documents').select('user_id, selfie_url').eq('id', kyc_id).maybeSingle();
  if (!doc) return NextResponse.json({ error: '書類が見つかりません' }, { status: 404 });
  const uid = (doc as { user_id: string }).user_id;

  const [{ data: prof }, { count: deals }, { count: reports }, { count: flags }] = await Promise.all([
    service.from('profiles').select('created_at, phone_verified_at').eq('id', uid).maybeSingle(),
    service.from('escrow_transactions').select('id', { count: 'exact', head: true }).or(`buyer_id.eq.${uid},seller_id.eq.${uid}`).eq('status', 'completed'),
    service.from('reports').select('id', { count: 'exact', head: true }).eq('target_type', 'user').eq('target_id', uid),
    service.from('moderation_events').select('id', { count: 'exact', head: true }).eq('actor_id', uid).gte('level', 3),
  ]);
  const p = prof as { created_at?: string; phone_verified_at?: string | null } | null;

  return NextResponse.json({
    items: kycReference({
      hasSelfie: !!(doc as { selfie_url?: string | null }).selfie_url,
      phoneVerified: !!p?.phone_verified_at,
      accountAgeDays: p?.created_at ? Math.floor((Date.now() - Date.parse(p.created_at)) / 86_400_000) : 0,
      completedDeals: deals ?? 0,
      reports: reports ?? 0,
      severeFlags: flags ?? 0,
    }),
  });
}
