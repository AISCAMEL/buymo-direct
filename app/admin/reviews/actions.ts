'use server';

import { revalidatePath } from 'next/cache';
import { adminContext, logAdminAction } from '@/lib/admin';

/** 評価を削除（規約違反・連絡先の記載など）。 */
export async function adminDeleteReview(id: string): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;
  const { data, error } = await ctx.supabase.from('reviews').delete().eq('id', id).select('reviewee_id');
  if (error) console.error('[admin/reviews] 削除に失敗:', error.message);
  const row = data?.[0] as { reviewee_id: string } | undefined;
  if (row) {
    await logAdminAction(ctx, 'review.delete', 'review', id);
    revalidatePath(`/users/${row.reviewee_id}`);
  }
  revalidatePath('/admin/reviews');
}
