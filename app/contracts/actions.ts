'use server';

import { headers } from 'next/headers';
import { after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { contractsWritable, createEscrowContract, loadForViewer, recordConsent, refreshContract, sendCopies } from '@/lib/contracts/service';

const PREVIEW = 'この環境では契約の操作はできません。';

/** 契約書に同意する（本人だけ）。 */
export async function agreeContract(id: string, input: { typedName: string; checks: string[]; bodySha256: string }): Promise<{ error: string | null }> {
  if (!contractsWritable()) return { error: PREVIEW };
  const svc = createServiceClient();
  try {
    const v = await loadForViewer(id, svc);
    if (!v) return { error: '契約書を開き直してください。メールのリンクから開くか、ログインしてください。' };
    const h = await headers();
    const ip = (h.get('x-vercel-forwarded-for') ?? h.get('x-forwarded-for') ?? '').split(',')[0].trim() || null;
    const error = await recordConsent(svc, v.bundle, v.viewer, {
      typedName: String(input?.typedName ?? ''), checks: Array.isArray(input?.checks) ? input.checks.map(String) : [], bodySha256: String(input?.bodySha256 ?? ''),
      ip, userAgent: h.get('user-agent')?.slice(0, 500) ?? null,
    });
    if (error) return { error };
    const r = await refreshContract(id, svc);
    // 完了のときは、完了の控えが別に送られている
    if (r?.status !== 'completed') after(() => sendCopies(svc, id, '自動').catch((e) => console.error('[contracts] 控えの送付に失敗:', e instanceof Error ? e.message : e)));
  } catch (e) {
    console.error('[contracts] 同意の処理に失敗:', e instanceof Error ? e.message : e);
    return { error: '手続きの途中で問題が起きました。画面を開き直して、同意が記録されているかご確認ください。' };
  }
  revalidatePath(`/contracts/${id}`);
  return { error: null };
}

/** 個人間売買の契約書を作る（売主・買主だけ）。 */
export async function startEscrowContract(escrowId: string): Promise<{ error: string } | { id: string }> {
  if (!contractsWritable()) return { error: PREVIEW };
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) return { error: 'ログインしてください。' };
  const svc = createServiceClient();
  const { data: tx } = await svc.from('escrow_transactions').select('buyer_id, seller_id').eq('id', escrowId).maybeSingle();
  if (!tx || (tx.buyer_id !== user.id && tx.seller_id !== user.id)) return { error: '取引が見つかりません。' };
  try {
    const r = await createEscrowContract(escrowId, tx.buyer_id === user.id ? '買主' : '売主', user.id, svc);
    revalidatePath(`/escrow/${escrowId}`);
    return r;
  } catch (e) {
    console.error('[contracts] 契約書の作成に失敗:', e instanceof Error ? e.message : e);
    return { error: '契約書を作れませんでした。時間をおいてお試しください。' };
  }
}
