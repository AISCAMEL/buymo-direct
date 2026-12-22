'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { LOAN_APR_FROM } from '@/lib/constants';
import { LOAN_TERMS, monthlyPayment } from '@/lib/loan';
import { sendEmail, sendReceiptEmail, emailLayout, opsEmail } from '@/lib/email';
import { findBlock } from '@/lib/leads/blocks';
import { formatYen } from '@/lib/format';

export interface LoanApplyInput {
  listingId?: string;
  fullName: string;
  phone: string;
  email: string;
  birthYear?: number;
  annualIncome?: number;
  employment?: string;
  vehiclePrice: number;
  downPayment: number;
  termMonths: number;
  escrowFee?: number;
  optionsTotal?: number;
  loanFee?: number;
  note?: string;
}

/** ローン仮審査申込を登録（要ログイン・本人のみ／RLS）。 */
export async function submitLoanApplication(
  input: LoanApplyInput
): Promise<{ error: string | null; id?: string; mail?: 'sent' | 'delayed' | 'none' }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: '申込にはログインが必要です' };

  if (!input.fullName.trim() || !input.email.trim()) {
    return { error: 'お名前とメールアドレスは必須です' };
  }
  const { contactValidationErrors } = await import('@/lib/contact-validation.server');
  const contactErrors = await contactValidationErrors({ phone: input.phone, email: input.email });
  if (contactErrors.length) return { error: contactErrors[0] };
  const term = LOAN_TERMS.includes(input.termMonths) ? input.termMonths : 60;
  // ローン購入：車両価格＋エスクロー＋OP＋ローン手数料 − 頭金 が融資額
  const addOns = Math.max(0, input.escrowFee ?? 0) + Math.max(0, input.optionsTotal ?? 0) + Math.max(0, input.loanFee ?? 0);
  const grandTotal = Math.max(0, input.vehiclePrice) + addOns;
  const financed = Math.max(0, grandTotal - Math.max(0, input.downPayment));
  const est = monthlyPayment(financed, LOAN_APR_FROM, term);

  const { data, error } = await supabase
    .from('loan_applications')
    .insert({
      applicant_id: user.id,
      listing_id: input.listingId ?? null,
      full_name: input.fullName.trim(),
      phone: input.phone.trim(),
      email: input.email.trim(),
      birth_year: input.birthYear ?? null,
      annual_income: input.annualIncome ?? null,
      employment: input.employment ?? null,
      vehicle_price: input.vehiclePrice,
      down_payment: Math.max(0, input.downPayment),
      term_months: term,
      est_monthly: est,
      note: input.note?.trim() || null,
      status: 'submitted',
    })
    .select('id')
    .single();

  if (error || !data) return { error: error?.message ?? '申込の保存に失敗しました' };

  // 運営へ通知（ベストエフォート）。ブロック中の相手（/admin/inquiries/blocks）からの申込は通知しない（申込は記録する）
  const block = await findBlock({ email: input.email, phone: input.phone });
  if (block) console.warn(`[loan] ブロック中の相手（${block.kind}）からの申込：運営通知を送りません（${data.id}）`);
  // 申込者への受付メール（ブロック中の相手には送らない）
  const mail = block ? 'delayed' as const : await sendReceiptEmail('loan', input.email, {
    subject: '【BUYMO】ローン仮審査のお申し込みを受け付けました', title: 'ローン仮審査のお申し込みを受け付けました', name: input.fullName.trim(),
    lines: [`車両価格：${formatYen(input.vehiclePrice)}`, `頭金：${formatYen(Math.max(0, input.downPayment))}／${term}回払い`, `月々の目安：${formatYen(est)}`],
    after: ['担当者が正式な申請フォームをメールでお送りします。ご記入・ご返送をお願いします。', '審査の状況はマイページでも確認できます。'],
    link: { label: '申込状況を確認する', path: '/dashboard/loans' },
  });
  const ops = block ? null : opsEmail();
  if (ops) {
    await sendEmail({
      to: ops,
      subject: `【ローン仮審査】新規申込 - ${input.fullName.trim()}`,
      html: emailLayout(
        'ローン仮審査の新規申込',
        `<p>${input.fullName.trim()} 様より仮審査の申込がありました。</p>
         <ul>
           <li>電話: ${input.phone.trim()}</li>
           <li>メール: ${input.email.trim()}</li>
           <li>車両価格: ${formatYen(input.vehiclePrice)} / 頭金 ${formatYen(input.downPayment)} / ${term}回</li>
           <li>月々目安: ${formatYen(est)}</li>
           <li>申込者への受付メール: ${mail === 'sent' ? '送信済み' : '送れていません（電話でご連絡ください）'}</li>
         </ul>
         <p>管理画面の「ローン審査」からご対応ください。</p>`
      ),
    });
  }

  return { error: null, id: data.id, mail };
}
