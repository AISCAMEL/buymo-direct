'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { adminContext, logAdminAction } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { confirmOk } from '@/lib/test-cleanup';
import { closeOrphanedInquiries } from '@/lib/leads/reflect';
import { BULK_TABLES } from '@/lib/bulk-delete';

/** 本部の一覧画面：チェックしたもの（または表示中すべて）をまとめて削除する。 */
export async function bulkDelete(formData: FormData): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;
  const key = String(formData.get('table') ?? '');
  const t = BULK_TABLES[key];
  if (!t) return;
  const back = t.path;
  if (!confirmOk(String(formData.get('confirm') ?? ''))) redirect(`${back}?bulk=confirm`);

  const mode = String(formData.get('mode') ?? 'checked');
  const ids = Array.from(new Set((mode === 'all' ? formData.getAll('all_ids') : formData.getAll('ids')).map(String).filter(Boolean)));
  if (!ids.length) redirect(`${back}?bulk=none`);

  const svc = createServiceClient();
  let deleted = 0;
  const gone: string[] = [];
  // 多すぎるとURLが長くなるので100件ずつ
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const { error, count } = await svc.from(t.table).delete({ count: 'exact' }).in('id', chunk);
    if (!error) { deleted += count ?? chunk.length; gone.push(...chunk); }
  }
  // 受付一覧に残った申込の督促・声かけメールを止める
  if (gone.length && ['appraisal_requests', 'haisha_requests', 'contact_messages'].includes(t.table)) await closeOrphanedInquiries(t.table, gone);
  try { await logAdminAction(ctx, `bulk_delete.${t.table}`, t.table, `${deleted}件削除`); } catch { /* 続ける */ }
  revalidatePath(back);
  revalidatePath('/admin');
  redirect(`${back}?bulk=done&n=${deleted}`);
}
