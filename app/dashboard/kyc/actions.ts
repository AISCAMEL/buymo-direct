'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { alertOps } from '@/lib/ops-alert';

/** KYC 書類を提出（upsert）。Storage へのアップロードはクライアント側で行う。 */
export async function submitKyc(
  idFrontPath: string,
  selfiePath: string | null
): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/dashboard/kyc');

  // 自分の保管場所に上げた書類だけを受け付ける（他人の書類の場所を指定できないように）
  const own = (p: string) => p.startsWith(`${user.id}/`) && !p.includes('..');
  if (!own(idFrontPath) || (selfiePath !== null && !own(selfiePath))) return { error: '書類をもう一度選び直してください' };

  const svc = createServiceClient();
  const { data: prof, error: profErr } = await svc.from('profiles').select('kyc_status, display_name').eq('id', user.id).maybeSingle();
  if (profErr || !prof) return { error: '提出に失敗しました。時間をおいてお試しください。' };
  if ((prof as { kyc_status?: string }).kyc_status === 'verified') return { error: '本人確認はすでに完了しています' };

  const { error } = await svc.from('kyc_documents').upsert(
    {
      user_id: user.id,
      id_front_url: idFrontPath,
      selfie_url: selfiePath,
      status: 'pending',
      submitted_at: new Date().toISOString(),
      reviewed_at: null,
      note: null,
    },
    { onConflict: 'user_id' }
  );
  if (error) return { error: '提出に失敗しました。時間をおいてお試しください。' };

  const { error: stErr } = await svc.from('profiles').update({ kyc_status: 'pending' }).eq('id', user.id).neq('kyc_status', 'verified');
  if (stErr) return { error: '提出に失敗しました。もう一度お試しください。' };

  // 本部へ審査のお願い（書類・氏名はメールに載せない）
  after(() => alertOps('本人確認の書類が届きました', ['管理画面の「本人確認審査」で、書類を確認してください。'], '/admin/kyc'));

  revalidatePath('/dashboard/kyc');
  revalidatePath('/admin/kyc');
  return { error: null };
}
