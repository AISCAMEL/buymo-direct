'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { adminContext, logAdminAction } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { confirmOk } from '@/lib/test-cleanup';

type Svc = ReturnType<typeof createServiceClient>;

/** 失敗しても止めない（テーブルが無い環境もあるため） */
async function tryDel(p: PromiseLike<unknown>) {
  try { await p; } catch { /* 無視 */ }
}

/** 1人分：アカウントと、そのアカウントのデータを消す。 */
async function deleteOne(svc: Svc, uid: string): Promise<string | null> {
  // 先に「自動では消えないつながり」を外す（これがあるとアカウントを消せない）
  const { data: ds } = await svc.from('dealers').select('id').eq('owner_id', uid);
  const dealerIds = ((ds ?? []) as { id: string }[]).map((d) => d.id);
  if (dealerIds.length) {
    await tryDel(svc.from('auction_listings').delete().in('dealer_id', dealerIds));
    await tryDel(svc.from('listings').delete().in('dealer_id', dealerIds));
    await tryDel(svc.from('dealers').delete().in('id', dealerIds));
  }
  await tryDel(svc.from('dealer_staff').update({ invited_by: null }).eq('invited_by', uid));
  await tryDel(svc.from('coupon_uses').delete().eq('user_id', uid));
  await tryDel(svc.from('escrow_checklists').delete().eq('user_id', uid));
  await tryDel(svc.from('escrow_disputes').delete().eq('raised_by', uid));
  await tryDel(svc.from('appointments').delete().eq('proposed_by', uid));
  // 取引は相手側の画面にも出るので、本人が関わる取引ごと消す
  await tryDel(svc.from('escrow_transactions').delete().or(`buyer_id.eq.${uid},seller_id.eq.${uid}`));
  await tryDel(svc.from('listings').delete().eq('seller_id', uid));

  // アカウント本体（プロフィールと、ひもづくデータの多くは一緒に消える）
  const { error } = await svc.auth.admin.deleteUser(uid);
  return error ? error.message : null;
}

/** 選んだテスト・デモのアカウントを、データごと削除する。 */
export async function deleteTestAccounts(formData: FormData): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;
  if (!confirmOk(String(formData.get('confirm') ?? ''))) redirect('/admin/cleanup?err=confirm');

  // 「表示中をすべて削除」なら一覧に出ているもの全部、「チェックしたものを削除」ならチェックしたものだけ
  const mode = String(formData.get('mode') ?? 'checked');
  const ids = (mode === 'all' ? formData.getAll('all_uid') : formData.getAll('uid')).map(String).filter(Boolean);
  if (!ids.length) redirect('/admin/cleanup?err=none');

  const svc = createServiceClient();
  // 本部（管理者）と自分自身は絶対に消さない
  const { data: profs } = await svc.from('profiles').select('id, role').in('id', ids);
  const admins = new Set(((profs ?? []) as { id: string; role: string | null }[]).filter((p) => p.role === 'admin').map((p) => p.id));
  const targets = ids.filter((id) => id !== ctx.userId && !admins.has(id));

  let ok = 0;
  const failed: string[] = [];
  for (const uid of targets) {
    const err = await deleteOne(svc, uid);
    if (err) failed.push(err); else ok++;
  }
  try {
    await logAdminAction(ctx, 'cleanup.delete_test_accounts', 'user', `${ok}件削除・${failed.length}件失敗`);
  } catch { /* 監査ログが無くても続ける */ }

  revalidatePath('/admin');
  revalidatePath('/admin/cleanup');
  redirect(`/admin/cleanup?done=${ok}&failed=${failed.length}&skipped=${ids.length - targets.length}`);
}
