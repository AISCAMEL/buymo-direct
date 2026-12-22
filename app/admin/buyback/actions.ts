'use server';

import { revalidatePath } from 'next/cache';
import { adminContext, logAdminAction } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { createNotification } from '@/lib/notifications';
import { formatYen } from '@/lib/format';

type BuybackStatus = 'pending' | 'in_review' | 'approved' | 'rejected' | 'completed';
const VALID: BuybackStatus[] = ['pending', 'in_review', 'approved', 'rejected', 'completed'];

/** 買取保証申請のステータスを更新（不承認時は理由を保存）。 */
export async function updateBuybackStatus(formData: FormData): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;

  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '') as BuybackStatus;
  const reason = String(formData.get('rejection_reason') ?? '').trim();
  const transportRaw = String(formData.get('transport_fee') ?? '').trim();
  if (!id || !VALID.includes(status)) return;

  const patch: Record<string, unknown> = {
    status,
    reviewer_id: ctx.userId,
    reviewed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  patch.rejection_reason = status === 'rejected' ? reason || null : null;

  const service = createServiceClient();

  const { data: cur, error: readErr } = await service
    .from('buyback_requests')
    .select('status, seller_id, listing_id, maker, model, year, buyback_price')
    .eq('id', id)
    .maybeSingle();
  const row = cur as { status: BuybackStatus; seller_id: string | null; listing_id: string | null; maker: string; model: string; year: number; buyback_price: number } | null;
  if (readErr || !row) { console.error('[buyback] 申請を読めませんでした:', readErr?.message ?? '見つからない'); return; }

  // 承認・完了時は、遠方の陸送費を確定し「保証額 − 陸送費」を実支払額として記録する。
  if (status === 'approved' || status === 'completed') {
    const buybackPrice = Number(row.buyback_price ?? 0);
    const transportFee = Math.max(0, Math.round(Number(transportRaw) || 0));
    patch.transport_fee = transportFee;
    patch.payout_amount = Math.max(0, buybackPrice - transportFee);
  }

  const { data: done, error } = await service.from('buyback_requests').update(patch).eq('id', id).eq('status', row.status).select('id');
  if (error || !done?.length) { console.error('[buyback] 状態の更新に失敗:', error?.message ?? 'ほかの人が先に更新'); return; }
  await logAdminAction(ctx, 'buyback_status', 'buyback_request', id, status);

  if (status !== row.status) {
    // 買取が決まったら、公開中の出品を取り下げる（ほかの人に売れないように）。商談中の出品には触らない
    if (row.listing_id && (status === 'approved' || status === 'completed')) {
      const { error: lErr } = status === 'approved'
        ? await service.from('listings').update({ status: 'closed' }).eq('id', row.listing_id).eq('status', 'active')
        : await service.from('listings').update({ status: 'sold' }).eq('id', row.listing_id).in('status', ['active', 'closed']);
      if (lErr) console.error('[buyback] 出品の取り下げに失敗:', lErr.message);
    }
    const car = `${row.year}年 ${row.maker} ${row.model}`;
    const pay = formatYen(Number(patch.payout_amount ?? 0));
    const text: Partial<Record<BuybackStatus, [string, string]>> = {
      approved: ['買取保証のお申し込みを承認しました', `${car}を${pay}で買い取ります。引き取りの日程と書類は、担当者からご連絡します。`],
      rejected: ['買取保証の審査結果のお知らせ', `${car}は、今回は買取保証での買取を見送りとさせていただきました。${reason ? `理由：${reason}。` : ''}${row.status === 'approved' && row.listing_id ? '出品は取り下げ中のため、続けて販売するときは出品管理から再公開してください。' : ''}`],
      completed: ['買取が完了しました', `${car}の買取が完了しました（お支払い額 ${pay}）。ありがとうございました。`],
    };
    const m = text[status];
    if (m && row.seller_id) {
      try { await createNotification(row.seller_id, 'system', m[0], m[1], '/dashboard/buyback'); }
      catch (e) { console.error('[buyback] お知らせに失敗:', e instanceof Error ? e.message : e); }
    }
  }
  revalidatePath('/dashboard/buyback');
  revalidatePath('/admin/buyback');
}
