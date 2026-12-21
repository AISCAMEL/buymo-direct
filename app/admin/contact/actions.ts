'use server';

import { revalidatePath } from 'next/cache';
import { adminContext, logAdminAction } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { liveDeps, setLeadStatus } from '@/lib/leads/pipeline';
import { sourceRefs } from '@/lib/leads/source-status';
import type { LeadStatus } from '@/lib/leads/types';

const TO_LEAD: Record<string, LeadStatus> = { new: 'new', in_progress: 'contacted', resolved: 'closed' };

/** お問い合わせの状態を変え、受付一覧の状態もそろえる（お客様への通知はしない） */
export async function setContactStatus(formData: FormData): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;
  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '');
  if (!id || !TO_LEAD[status]) return;

  const { error } = await createServiceClient().from('contact_messages').update({ status }).eq('id', id);
  if (error) { console.error('[contact] 状態の更新に失敗:', error.message); return; }
  await logAdminAction(ctx, 'contact_status', 'contact_message', id, status);
  try {
    const deps = await liveDeps();
    const lead = (await deps.store.ready()) ? await deps.store.findLeadByRef('contact_messages', id) : null;
    // 買取の申込などと1件にまとまっている案件は、受付一覧の状態を変えない（査定が終わったことにしない）
    if (lead && lead.kind === 'contact' && sourceRefs(lead.refs).length === 1) await setLeadStatus(lead.id, TO_LEAD[status], deps);
  } catch (e) { console.error('[contact] 受付一覧への反映に失敗:', e instanceof Error ? e.message : e); }
  revalidatePath('/admin/contact');
  revalidatePath('/admin/inquiries');
  revalidatePath('/admin');
}
