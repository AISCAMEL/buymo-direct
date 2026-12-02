'use server';

import { revalidatePath } from 'next/cache';
import { adminContext } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { createNotification } from '@/lib/notifications';
import { isDecision, KIND_LABEL, STATUS_LABEL, type SupportKind } from '@/lib/dealer-support';

/** 本部の判断を記録し、依頼した加盟店に知らせる。 */
export async function decideSupportRequest(id: string, formData: FormData): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;
  const svc = createServiceClient();
  const { data: row } = await svc
    .from('dealer_support_requests')
    .select('id, kind, car_name, user_id, self_price, requested_amount')
    .eq('id', id)
    .maybeSingle();
  const r = row as { id: string; kind: SupportKind; car_name: string; user_id: string | null; self_price: number | null; requested_amount: number | null } | null;
  if (!r) return;

  const status = String(formData.get('status') || '');
  if (!isDecision(r.kind, status)) return;
  const raw = String(formData.get('hq_amount') || '').replace(/[^0-9]/g, '');
  let hqAmount: number | null = raw ? Number(raw) : null;
  // OK なら加盟店の査定額、承認で金額未入力なら希望額をそのまま採用
  if (status === 'ok' && hqAmount == null) hqAmount = r.self_price;
  if (status === 'approved' && hqAmount == null) hqAmount = r.requested_amount;
  if (status === 'declined' || status === 'rejected') hqAmount = null;
  const comment = String(formData.get('hq_comment') || '').trim() || null;

  await svc.from('dealer_support_requests').update({
    status,
    hq_amount: hqAmount,
    hq_comment: comment,
    decided_by: ctx.userId,
    decided_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq('id', id);

  if (r.user_id) {
    const amount = hqAmount != null ? `（${hqAmount.toLocaleString('ja-JP')}円）` : '';
    await createNotification(
      r.user_id, 'system',
      `本部から${KIND_LABEL[r.kind]}の返答：${STATUS_LABEL[status as keyof typeof STATUS_LABEL]}`,
      `${r.car_name}${amount}${comment ? ` ${comment}` : ''}`,
      `/dealer/support?tab=${r.kind}`,
    ).catch(() => {});
  }
  revalidatePath('/admin/dealer-support');
}
