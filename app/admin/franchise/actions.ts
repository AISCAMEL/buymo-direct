'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { redirect } from 'next/navigation';
import { ensureApprovedDealer } from '@/app/admin/leads/issue-dealer';
import { adminContext, logAdminAction } from '@/lib/admin';
import { createNotification } from '@/lib/notifications';
import { createServiceClient } from '@/lib/supabase/service';

/** 入金確認（請求/振込が済んだ）。 */
export async function adminMarkFranchisePaid(id: string): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;
  await ctx.supabase.from('franchise_applications')
    .update({ status: 'paid', paid_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', id);
  await logAdminAction(ctx, 'franchise.paid', 'franchise_application', id);
  revalidatePath('/admin/franchise');
}

/** 請求済みに変更。 */
export async function adminMarkFranchiseInvoiced(id: string): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;
  await ctx.supabase.from('franchise_applications')
    .update({ status: 'invoiced', updated_at: new Date().toISOString() })
    .eq('id', id);
  await logAdminAction(ctx, 'franchise.invoiced', 'franchise_application', id);
  revalidatePath('/admin/franchise');
}

/** 加盟承認：加盟店を作成し、業者（買取加盟）＋有料会員（月会費開始）に。 */
export async function adminApproveFranchise(id: string): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;
  const svc = createServiceClient();

  const { data: appRow } = await svc
    .from('franchise_applications')
    .select('id, status, user_id, company_name, contact_name, phone, prefecture')
    .eq('id', id)
    .maybeSingle();
  const app = appRow as {
    status: string; user_id?: string; company_name?: string | null; contact_name?: string | null; phone?: string | null; prefecture?: string | null;
  } | null;
  const fail = (msg: string) => redirect(`/admin/franchise?error=${encodeURIComponent(msg)}`);
  if (!app?.user_id) return fail('申込が見つかりません。');
  if (app.status !== 'paid') return fail('入金確認が済んだ申込だけ承認できます。画面を読み込み直してご確認ください。');

  // 加盟店を承認済みにする（無ければ作成・審査中なら承認・停止中はエラー）
  const issued = await ensureApprovedDealer(app.user_id, {
    name: app.company_name || app.contact_name || '（店舗名未設定）',
    company_name: app.company_name ?? null,
    phone: app.phone ?? null,
    prefecture: app.prefecture ?? null,
  });
  if (!issued.ok) return fail(issued.error);

  // 業者（買取加盟）＋ 有料会員（月会費開始）
  const { error: profErr } = await svc.from('profiles').update({ account_type: 'business', business_kind: 'buyback', member_tier: 'paid' }).eq('id', app.user_id);
  if (profErr) return fail(`会員の区分を変更できませんでした：${profErr.message}`);

  const { error: appErr } = await svc.from('franchise_applications')
    .update({ status: 'approved', decided_by: ctx.userId, decided_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', id);
  if (appErr) return fail(`申込の状態を保存できませんでした：${appErr.message}`);
  await logAdminAction(ctx, 'franchise.approve', 'franchise_application', id, issued.dealerId);
  revalidatePath('/admin/franchise');
  redirect('/admin/franchise');
}

/** 見送り。 */
export async function adminRejectFranchise(id: string): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;
  const { data, error } = await ctx.supabase.from('franchise_applications')
    .update({ status: 'rejected', decided_by: ctx.userId, decided_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', id).neq('status', 'rejected').select('user_id');
  if (error) redirect(`/admin/franchise?error=${encodeURIComponent(`見送りを保存できませんでした：${error.message}`)}`);
  if (!data?.length) {
    revalidatePath('/admin/franchise');
    return;
  }
  const userId = (data[0] as { user_id: string | null }).user_id;
  if (userId) {
    after(() => createNotification(userId, 'system', '加盟のお申し込みの審査結果', '審査の結果、今回は加盟を見送らせていただくことになりました。', '/franchise')
      .catch((e) => console.error('[franchise] 見送りの通知に失敗:', e instanceof Error ? e.message : e)));
  }
  await logAdminAction(ctx, 'franchise.reject', 'franchise_application', id);
  revalidatePath('/admin/franchise');
}
