'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createServiceClient } from '@/lib/supabase/service';
import { requireAdmin, logAdminChange } from '@/lib/admin';
import { createNotification } from '@/lib/notifications';

// 加盟店の状態変更はサービスクライアントで行う（設定画面の保存と同じ方式）。
// 通常クライアント（anon key + セッション）だと dealers テーブルの RLS に弾かれ、
// エラーなく0件更新で終わってしまうため、停止・承認などが反映されなかった。

type DealerRow = { id: string; owner_id: string; name: string };

/** 結果を加盟店管理の画面に出して終わる。 */
function done(kind: 'notice' | 'error', message: string): never {
  revalidatePath('/admin/dealers');
  redirect(`/admin/dealers?${kind}=${encodeURIComponent(message)}`);
}

/** 今の状態が from のときだけ変更し、変えた加盟店を返す（同時操作・二度押しでは2回目を止める）。 */
async function changeDealer(dealerId: string, from: string, patch: Record<string, unknown>): Promise<DealerRow> {
  const { data, error } = await createServiceClient().from('dealers')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', dealerId).eq('status', from).select('id, owner_id, name');
  if (error) done('error', `保存できませんでした：${error.message}`);
  const row = (data as DealerRow[] | null)?.[0];
  if (!row) done('error', 'ほかの操作で先に状態が変わりました。今の状態をご確認ください。');
  return row;
}

async function notifyOwner(d: DealerRow, title: string, body: string): Promise<void> {
  await createNotification(d.owner_id, 'system', title, body, '/dealer/dashboard')
    .catch((e) => console.error('[admin/dealers] 通知に失敗:', e));
}

export async function approveDealer(dealerId: string): Promise<void> {
  await requireAdmin();
  const d = await changeDealer(dealerId, 'pending', { status: 'approved', approved_at: new Date().toISOString(), rejection_note: null });
  await notifyOwner(d, '加盟店として承認されました', `「${d.name}」の審査が完了しました。加盟店ページが使えます。`);
  done('notice', `「${d.name}」を承認し、本人にお知らせしました。`);
}

export async function rejectDealer(dealerId: string, formData: FormData): Promise<void> {
  await requireAdmin();
  const note = String(formData.get('note') ?? '').trim() || '店舗設定の内容をご確認のうえ、直したら本部サポートへご連絡ください。';
  const d = await changeDealer(dealerId, 'pending', { rejection_note: note });
  await notifyOwner(d, '加盟店の審査について、ご確認のお願い', `「${d.name}」は、今回は承認できませんでした。理由：${note}`);
  done('notice', `「${d.name}」を却下し、理由を本人にお知らせしました。`);
}

export async function suspendDealer(dealerId: string): Promise<void> {
  const { user } = await requireAdmin();
  const supabase = createServiceClient();
  const d = await changeDealer(dealerId, 'approved', { status: 'suspended' });

  // 公開中の車両を非公開にする（取引中・売約済みはそのまま）。失敗したら停止も取り消し、もう一度押せるようにする
  const { data: closed, error } = await supabase.from('listings')
    .update({ status: 'closed' }).eq('dealer_id', dealerId).eq('status', 'active').select('id');
  if (error) {
    await supabase.from('dealers').update({ status: 'approved' }).eq('id', dealerId).eq('status', 'suspended');
    done('error', `車両を非公開にできなかったため、停止していません：${error.message}`);
  }
  const n = closed?.length ?? 0;
  await logAdminChange({ supabase, userId: user.id } as any, 'dealer.suspend', 'dealer', dealerId, { status: 'approved' }, { status: 'suspended', closed_listing_ids: (closed ?? []).map((l) => l.id) });
  await notifyOwner(d, '加盟店の利用を停止しました', `「${d.name}」の利用を停止し、公開中の車両${n}台を非公開にしました。詳しくは本部サポートへお問い合わせください。`);
  done('notice', `「${d.name}」を停止し、公開中の車両${n}台を非公開にしました。停止を解除しても、車両は自動では公開に戻りません。`);
}

export async function reinstateDealer(dealerId: string): Promise<void> {
  const { user } = await requireAdmin();
  const supabase = createServiceClient();
  const d = await changeDealer(dealerId, 'suspended', { status: 'approved' });
  await logAdminChange({ supabase, userId: user.id } as any, 'dealer.reinstate', 'dealer', dealerId, { status: 'suspended' }, { status: 'approved' });
  await notifyOwner(d, '加盟店の停止を解除しました', `「${d.name}」の停止を解除しました。非公開になった車両は、在庫の画面から1台ずつ再出品してください。`);
  done('notice', `「${d.name}」の停止を解除しました。車両は非公開のままです。加盟店が在庫の画面から再出品します。`);
}

export async function setCommissionRate(formData: FormData): Promise<void> {
  const { user } = await requireAdmin();
  const dealerId = String(formData.get('dealer_id') ?? '');
  const rate = parseFloat(String(formData.get('rate') ?? ''));
  if (!dealerId || isNaN(rate) || rate < 0 || rate > 100) return;
  const supabase = createServiceClient();
  const { data: old } = await (supabase as any).from('dealers').select('commission_rate').eq('id', dealerId).maybeSingle();
  await (supabase as any).from('dealers').update({ commission_rate: rate }).eq('id', dealerId);
  await logAdminChange({ supabase, userId: user.id } as any, 'dealer.commission', 'dealer', dealerId,
    { commission_rate: old?.commission_rate ?? null }, { commission_rate: rate });
  revalidatePath('/admin/dealers');
}
