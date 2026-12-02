'use server';

import { revalidatePath } from 'next/cache';
import { adminContext } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { createNotification } from '@/lib/notifications';
import { REFERRED_BENEFITS, REFERRER_REWARD, DEAL_KIND_LABEL } from '@/lib/referral';

/** 成約を確認（紹介された人の取引が完了した）。 */
export async function markReferralCompleted(id: string, formData: FormData): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;
  const kind = String(formData.get('deal_kind') || '');
  const benefit = String(formData.get('referred_benefit') || '');
  if (!(kind in DEAL_KIND_LABEL)) return;
  const svc = createServiceClient();
  const { data } = await svc.from('referrals')
    .update({
      status: 'completed',
      deal_kind: kind,
      deal_note: String(formData.get('deal_note') || '').trim() || null,
      referred_benefit: benefit in REFERRED_BENEFITS ? benefit : null,
      completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id).in('status', ['registered'])
    .select('referrer_id').maybeSingle();
  const referrer = (data as { referrer_id?: string } | null)?.referrer_id;
  if (referrer) {
    await createNotification(referrer, 'system', 'ご紹介の方が成約しました',
      `ありがとうございます。${REFERRER_REWARD.toLocaleString('ja-JP')}円分のデジタルギフトを準備しています。`, '/dashboard/referral').catch(() => {});
  }
  revalidatePath('/admin/referrals');
}

/** 特典（デジタルギフト）を送った。 */
export async function markReferralRewarded(id: string): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;
  const svc = createServiceClient();
  const { data } = await svc.from('referrals')
    .update({ status: 'rewarded', rewarded_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', id).eq('status', 'completed')
    .select('referrer_id, reward_amount').maybeSingle();
  const r = data as { referrer_id?: string; reward_amount?: number } | null;
  if (r?.referrer_id) {
    await createNotification(r.referrer_id, 'system', '紹介の特典をお送りしました',
      `${(r.reward_amount ?? REFERRER_REWARD).toLocaleString('ja-JP')}円分のデジタルギフトをお送りしました。ご登録のメールをご確認ください。`, '/dashboard/referral').catch(() => {});
  }
  revalidatePath('/admin/referrals');
}

/** 対象外にする（自己紹介・キャンセルなど）。 */
export async function cancelReferral(id: string): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;
  const svc = createServiceClient();
  await svc.from('referrals').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', id).neq('status', 'rewarded');
  revalidatePath('/admin/referrals');
}
