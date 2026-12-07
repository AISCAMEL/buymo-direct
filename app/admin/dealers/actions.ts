'use server';

import { revalidatePath } from 'next/cache';
import { createServiceClient } from '@/lib/supabase/service';
import { requireAdmin, logAdminChange } from '@/lib/admin';

// 加盟店の状態変更はサービスクライアントで行う（設定画面の保存と同じ方式）。
// 通常クライアント（anon key + セッション）だと dealers テーブルの RLS に弾かれ、
// エラーなく0件更新で終わってしまうため、停止・承認などが反映されなかった。

export async function approveDealer(dealerId: string): Promise<void> {
  await requireAdmin();
  const supabase = createServiceClient();
  await (supabase as any).from('dealers').update({
    status: 'approved',
    approved_at: new Date().toISOString(),
    rejection_note: null,
  }).eq('id', dealerId);
  revalidatePath('/admin/dealers');
}

export async function rejectDealer(dealerId: string, formData: FormData): Promise<void> {
  await requireAdmin();
  const note = String(formData.get('note') ?? '');
  const supabase = createServiceClient();
  await (supabase as any).from('dealers').update({
    status: 'pending',
    rejection_note: note || '申請内容を確認のうえ再申請してください。',
  }).eq('id', dealerId);
  revalidatePath('/admin/dealers');
}

export async function suspendDealer(dealerId: string): Promise<void> {
  const { user } = await requireAdmin();
  const supabase = createServiceClient();
  await (supabase as any).from('dealers').update({ status: 'suspended' }).eq('id', dealerId);
  await logAdminChange({ supabase, userId: user.id } as any, 'dealer.suspend', 'dealer', dealerId, { status: 'approved' }, { status: 'suspended' });
  revalidatePath('/admin/dealers');
}

export async function reinstateDealer(dealerId: string): Promise<void> {
  const { user } = await requireAdmin();
  const supabase = createServiceClient();
  await (supabase as any).from('dealers').update({ status: 'approved' }).eq('id', dealerId);
  await logAdminChange({ supabase, userId: user.id } as any, 'dealer.reinstate', 'dealer', dealerId, { status: 'suspended' }, { status: 'approved' });
  revalidatePath('/admin/dealers');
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
