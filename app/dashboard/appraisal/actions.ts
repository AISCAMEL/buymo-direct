'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

export async function requestAppraisal(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const year = parseInt(String(formData.get('year') ?? ''));
  const mileage_km = parseInt(String(formData.get('mileage_km') ?? ''));

  if (!formData.get('maker') || !formData.get('model') || !year || !mileage_km || !formData.get('prefecture')) {
    return;
  }

  await (supabase as any).from('appraisal_requests').insert({
    user_id: user.id,
    maker: String(formData.get('maker')).trim(),
    model: String(formData.get('model')).trim(),
    year,
    mileage_km,
    prefecture: String(formData.get('prefecture')),
    condition: String(formData.get('condition') ?? 'good'),
    notes: String(formData.get('notes') ?? '').trim() || null,
  });

  revalidatePath('/dashboard/appraisal');
}

/** 本部の提示を見て「すぐ買取」を申し込む。本部の案件ボードへ届け、お知らせを残す。 */
export async function chooseBuyback(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/dashboard/appraisal');
  const id = String(formData.get('id') ?? '');
  if (!id) return;

  const { createServiceClient } = await import('@/lib/supabase/service');
  const service = createServiceClient();
  const { data } = await service.from('appraisal_requests')
    .select('id, user_id, maker, model, year, mileage_km, prefecture, contact_name, contact_phone, contact_email, price_low, price_high, customer_choice')
    .eq('id', id).maybeSingle();
  const a = data as {
    user_id: string | null; maker: string; model: string; year: number; mileage_km: number; prefecture: string | null;
    contact_name: string | null; contact_phone: string | null; contact_email: string | null;
    price_low: number | null; price_high: number | null; customer_choice?: string | null;
  } | null;
  if (!a || a.user_id !== user.id || !a.price_low || !a.price_high) return;
  if (a.customer_choice === 'buyback') return; // 申し込み済み

  await service.from('appraisal_requests').update({ customer_choice: 'buyback', chosen_at: new Date().toISOString() }).eq('id', id);

  const { forwardLeadToGas } = await import('@/lib/gas-lead');
  const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`;
  await forwardLeadToGas({
    source: '本部提示 → すぐ買取の申し込み',
    name: a.contact_name ?? '会員',
    phone: a.contact_phone ?? undefined,
    email: a.contact_email ?? undefined,
    car: `${a.maker} ${a.model} ${a.year}年 / ${a.mileage_km.toLocaleString('ja-JP')}km`,
    lines: [a.prefecture ? `地域：${a.prefecture}` : null, `提示額：${yen(a.price_low)}〜${yen(a.price_high)}`, `査定ID：${id}`],
  });
  try {
    const { createNotification } = await import('@/lib/notifications');
    await createNotification(user.id, 'system', '買取のお申し込みを受け付けました',
      `${a.year}年 ${a.maker} ${a.model}の買取を受け付けました。担当者から、引き取りの日程と書類についてご連絡します。`, '/dashboard/appraisal');
  } catch { /* 通知失敗は無視 */ }
  revalidatePath('/dashboard/appraisal');
}
