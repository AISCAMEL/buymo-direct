'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { alertOps } from '@/lib/ops-alert';

// 会員区分（profiles）と申込の取消は本人が直接変えられないため、本人確認のうえ、本人の行だけをサーバー権限で更新する。

/** 有料会員に申し込む（本部承認制）。 */
export async function applyMembership(): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/membership');

  // 既存の申込中があれば重複作成しない
  const { data: existing } = await supabase
    .from('membership_applications')
    .select('id, status')
    .eq('user_id', user.id)
    .in('status', ['pending', 'approved'])
    .limit(1)
    .maybeSingle();
  if (!existing) {
    const { error } = await supabase.from('membership_applications').insert({ user_id: user.id, plan: 'standard', status: 'pending' });
    if (error) {
      console.error('[membership] 申込の保存に失敗:', error.message);
      redirect('/membership?error=save');
    }
    after(() => alertOps('有料会員の申込が届きました', ['管理画面で内容を確認してください。'], '/admin/members'));
  }
  // 有料申込＝業者トラック（買取を事業として行う意思表示）
  await createServiceClient().from('profiles').update({ account_type: 'business' }).eq('id', user.id);
  revalidatePath('/membership');
  redirect('/membership?applied=1');
}

/** 有料会員を解約（無料へ）。 */
export async function cancelMembership(): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const svc = createServiceClient();
  await svc.from('profiles').update({ member_tier: 'free' }).eq('id', user.id);
  await svc.from('membership_applications').update({ status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('user_id', user.id).in('status', ['pending', 'approved']);
  revalidatePath('/membership');
}
