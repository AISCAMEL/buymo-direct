'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { getPricingConfig } from '@/lib/settings';
import { computeFranchiseFee, type FranchisePaymentMethod } from '@/lib/franchise';
import { sendReceiptEmail } from '@/lib/email';
import { alertOps } from '@/lib/ops-alert';
import { findBlock } from '@/lib/leads/blocks';
import { normEmail } from '@/lib/leads/types';
import { readAttribution, attributionColumns } from '@/lib/attribution';

/** 買取加盟の申込。加盟金を支払い方法に応じて算出して記録。 */
export async function submitFranchise(formData: FormData): Promise<{ ok: boolean; error?: string } | void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/franchise');

  const method: FranchisePaymentMethod = String(formData.get('payment_method')) === 'card' ? 'card' : 'invoice';
  const contactName = String(formData.get('contact_name') || '').trim();
  if (!contactName) return { ok: false, error: 'ご担当者名をご入力ください。' };
  // 受付メールは会員のメールに送る（LINE の仮のメールは送らないので確かめない）
  const { contactValidationErrors } = await import('@/lib/contact-validation.server');
  const [contactError] = await contactValidationErrors({ phone: formData.get('phone'), email: normEmail(user.email) });
  if (contactError) return { ok: false, error: contactError };

  // 申込中が既にあれば二重作成しない
  const { data: existing } = await supabase
    .from('franchise_applications')
    .select('id')
    .eq('user_id', user.id)
    .in('status', ['pending', 'invoiced', 'paid'])
    .limit(1)
    .maybeSingle();
  if (existing) redirect('/franchise?applied=1');

  const cfg = await getPricingConfig();
  const fee = computeFranchiseFee(cfg.joiningFee, cfg.squareSurchargeRate, method);

  // 流入元（動線）を申込に焼き付ける。未適用の環境でも壊れないよう try で保護。
  const attrCols = attributionColumns(await readAttribution());

  const baseRow = {
    user_id: user.id,
    company_name: String(formData.get('company_name') || '').trim() || null,
    contact_name: contactName,
    phone: String(formData.get('phone') || '').trim() || null,
    prefecture: String(formData.get('prefecture') || '').trim() || null,
    payment_method: method,
    joining_fee: fee.joiningFee,
    surcharge: fee.surcharge,
    total: fee.total,
    note: String(formData.get('note') || '').trim() || null,
    status: 'pending',
  };

  let { error } = await supabase.from('franchise_applications').insert({ ...baseRow, ...attrCols });
  // 動線カラム未適用（マイグレーション前）でも申込は成立させる
  if (error && /column .* does not exist|utm_|referrer|landing_path/i.test(error.message)) {
    ({ error } = await supabase.from('franchise_applications').insert(baseRow));
  }
  if (error) return { ok: false, error: error.message };

  // 業者トラック（買取加盟）として明示（本人が直接変えられない項目のため、本人の行だけをサーバー権限で更新する）
  await createServiceClient().from('profiles').update({ account_type: 'business', business_kind: 'buyback' }).eq('id', user.id);

  // 買取加盟に至ったので、この申込者宛の買取オファー・ローンチは停止する（user_id またはメール一致）。
  try {
    const svc = createServiceClient();
    const filters = [`user_id.eq.${user.id}`];
    if (user.email) filters.push(`email.eq.${user.email}`);
    await svc
      .from('dealer_leads')
      .update({ campaign_status: 'converted', updated_at: new Date().toISOString() })
      .or(filters.join(','))
      .in('campaign_status', ['active', 'stopped']);
  } catch {
    /* ベストエフォート：失敗しても申込は成立 */
  }

  // 申込者への受付メール（ブロック中の相手には送らない）。失敗しても申込は成立（ログに残る）
  const block = await findBlock({ email: user.email ?? null, phone: baseRow.phone });
  if (!block) {
    after(() => alertOps('買取加盟（加盟金）の申込が届きました', [`会社名：${baseRow.company_name ?? '未入力'}`, `ご担当者：${contactName}`, `お支払い方法：${method === 'card' ? 'カード' : '請求書'}`, `加盟金の合計：${fee.total.toLocaleString('ja-JP')}円`], '/admin/franchise'));
    await sendReceiptEmail('franchise', user.email, {
      subject: '【BUYMO】買取加盟のお申し込みを受け付けました', title: '買取加盟のお申し込みを受け付けました', name: contactName,
      lines: [...(baseRow.company_name ? [`会社名：${baseRow.company_name}`] : []), `お支払い方法：${method === 'card' ? 'カード' : '請求書'}`, `加盟金の合計：${fee.total.toLocaleString('ja-JP')}円`],
      after: ['担当者が内容を確認し、お支払いと今後の流れをご連絡します。'],
      link: { label: '申込状況を確認する', path: '/franchise' },
    });
  }

  revalidatePath('/franchise');
  redirect('/franchise?applied=1');
}

/** 申込のキャンセル（本人）。 */
export async function cancelFranchise(id: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  // 本人には更新の権限が無いため、本人の申込だけをサーバー権限で取り消す
  await createServiceClient().from('franchise_applications')
    .update({ status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('id', id).eq('user_id', user.id).in('status', ['pending', 'invoiced']);
  revalidatePath('/franchise');
}
