import 'server-only';
import { createServiceClient } from '@/lib/supabase/service';

type LeadForIssue = { user_id?: string | null; name?: string | null; phone?: string | null; business_type_wish?: string | null };

/**
 * 申込から加盟店を発行する（承認済みで作成）。既に加盟店なら作らずにその id を返す。
 * 本人の会員登録（user_id）が必要。呼び出し元で管理者確認済みであること。
 */
export async function issueDealerForLead(l: LeadForIssue): Promise<{ ok: true; dealerId: string | null } | { ok: false; error: string }> {
  if (!l.user_id) return { ok: false, error: '発行には本人の会員登録が必要です。' };
  const svc = createServiceClient();
  const { data: existing } = await svc.from('dealers').select('id').eq('owner_id', l.user_id).maybeSingle();
  let dealerId = (existing as { id?: string } | null)?.id ?? null;
  if (!dealerId) {
    const businessType = l.business_type_wish === 'sole_proprietor' ? 'sole_proprietor' : 'corporation';
    const now = new Date().toISOString();
    const { data: created, error } = await svc.from('dealers').insert({
      owner_id: l.user_id,
      name: l.name || '（店舗名未設定）',
      phone: l.phone ?? null,
      business_type: businessType,
      status: 'approved',
      approved_at: now,
    }).select('id').single();
    if (error) return { ok: false, error: `加盟店を作成できませんでした：${error.message}` };
    dealerId = (created as { id?: string } | null)?.id ?? null;
    if (dealerId) {
      await svc.from('dealer_staff').insert({ dealer_id: dealerId, user_id: l.user_id, role: 'owner' }).then(() => {}, () => {});
    }
  }
  // 加盟で業者トラック（買取加盟＝全開放）へ
  await svc.from('profiles').update({ account_type: 'business', business_kind: 'buyback' }).eq('id', l.user_id);
  return { ok: true, dealerId };
}
