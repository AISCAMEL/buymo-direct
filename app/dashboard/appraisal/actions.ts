'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { CONDITION_LABEL } from '@/lib/appraisal-input';
import { normEmail } from '@/lib/leads/types';
import { isAppraisalEnded } from '@/lib/leads/source-status';

export async function requestAppraisal(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const year = parseInt(String(formData.get('year') ?? ''));
  const mileage_km = parseInt(String(formData.get('mileage_km') ?? ''));

  if (!formData.get('maker') || !String(formData.get('model') ?? '').trim() || !year || !Number.isFinite(mileage_km) || mileage_km < 0 || !formData.get('prefecture')) {
    redirect('/dashboard/appraisal?r=input');
  }

  const maker = String(formData.get('maker')).trim();
  const model = String(formData.get('model')).trim();
  const condition = String(formData.get('condition') ?? 'good');
  const meta = (user.user_metadata ?? {}) as { full_name?: string; name?: string; phone?: string };
  const contactEmail = normEmail(user.email); // LINE ログインの仮のメールは null になる
  // 自動返信は会員の連絡先に送る。架空の連絡先のままでは受け付けない
  const { contactValidationErrors } = await import('@/lib/contact-validation.server');
  if ((await contactValidationErrors({ phone: meta.phone, email: contactEmail })).length) redirect('/dashboard/appraisal?r=contact');
  const row = {
    user_id: user.id,
    maker,
    model,
    year,
    mileage_km,
    prefecture: String(formData.get('prefecture')),
    condition,
    notes: String(formData.get('notes') ?? '').trim() || null,
    // 連絡先も残す（担当者からの連絡・査定結果のメール・/status の照合に使う）
    contact_name: meta.full_name || meta.name || null,
    contact_phone: meta.phone || null,
    contact_email: contactEmail,
  };
  let appraisalId: string | null = null;
  try {
    const { createServiceClient } = await import('@/lib/supabase/service');
    const { findResent } = await import('@/lib/appraisal-dedupe');
    const service = createServiceClient();
    appraisalId = await findResent(service, row);
    if (!appraisalId) {
      const { data, error } = await service.from('appraisal_requests').insert(row).select('id').maybeSingle();
      if (error) throw new Error(error.message);
      appraisalId = (data as { id: string } | null)?.id ?? null;
    }
  } catch (err) {
    console.error('[appraisal] DB保存に失敗:', err instanceof Error ? err.message : err);
  }
  // この画面の一覧に残らない申込は「受け付けた」と見せない
  if (!appraisalId) redirect('/dashboard/appraisal?r=error');

  // 一元管理：これまで通知も自動返信も無かった入口。会員の連絡先（メール・LINE）で受付を知らせ、社内に通知する
  try {
    const { intakeLead, liveDeps } = await import('@/lib/leads/pipeline');
    const car = `${maker} ${model} ${year}年 / ${mileage_km.toLocaleString('ja-JP')}km`;
    await intakeLead({
      kind: 'kaitori',
      entry: 'マイページの査定依頼',
      name: meta.full_name || meta.name || '会員',
      phone: meta.phone ?? null,
      email: contactEmail,
      userId: user!.id,
      summary: car,
      lines: [`お車：${car}`, `地域：${String(formData.get('prefecture'))}`, `状態：${CONDITION_LABEL[condition] ?? condition}`],
      customerLines: [`お車：${car}`, `地域：${String(formData.get('prefecture'))}`],
      internalNotes: String(formData.get('notes') ?? '').trim() || null,
      ref: { table: 'appraisal_requests', id: appraisalId },
      register: true,
      source: 'マイページ',
    }, await liveDeps());
  } catch (err) {
    console.error('[appraisal] 受付後の動線に失敗:', err instanceof Error ? err.message : err);
  }

  revalidatePath('/dashboard/appraisal');
  redirect('/dashboard/appraisal?r=sent');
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
    .select('id, user_id, maker, model, year, mileage_km, prefecture, contact_name, contact_phone, contact_email, price_low, price_high, customer_choice, status')
    .eq('id', id).maybeSingle();
  const a = data as {
    user_id: string | null; maker: string; model: string; year: number; mileage_km: number; prefecture: string | null;
    contact_name: string | null; contact_phone: string | null; contact_email: string | null;
    price_low: number | null; price_high: number | null; customer_choice?: string | null; status: string;
  } | null;
  if (!a || a.user_id !== user.id || !a.price_low || !a.price_high) return;
  if (a.customer_choice === 'buyback' || isAppraisalEnded(a.status)) return; // 申し込み済み・対応が終わった査定

  await service.from('appraisal_requests').update({ customer_choice: 'buyback', chosen_at: new Date().toISOString() }).eq('id', id);

  // 一元管理：同じお客様の案件にまとめて社内に知らせ（自動返信も申込ごとに送る）、状態を「成約」へ（声かけメールは止まる）
  const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`;
  let lineAck = true; // 新しい案件になったときは、一元管理の自動返信（LINE）が届くので二重に送らない
  try {
    const { intakeLead, liveDeps, syncStatusByRef } = await import('@/lib/leads/pipeline');
    const deps = await liveDeps();
    const car = `${a.maker} ${a.model} ${a.year}年 / ${a.mileage_km.toLocaleString('ja-JP')}km`;
    const r = await intakeLead({
      kind: 'kaitori',
      entry: 'すぐ買取の申し込み（マイページ）',
      name: a.contact_name ?? '会員', phone: a.contact_phone, email: normEmail(a.contact_email ?? user.email), userId: user.id,
      summary: `${car}｜すぐ買取を選択`,
      lines: [`お車：${car}`, a.prefecture ? `地域：${a.prefecture}` : '', `提示額：${yen(a.price_low)}〜${yen(a.price_high)}`, `査定ID：${id}`].filter(Boolean),
      customerLines: [`お車：${car}`, `すぐ買取の金額：${yen(a.price_low)}〜${yen(a.price_high)}`],
      ref: { table: 'appraisal_buyback', id },
      register: true,
      source: 'マイページ',
    }, deps);
    lineAck = !r.jobs.some((j) => j.kind === 'autoreply_line' && j.status === 'sent');
    await syncStatusByRef('appraisal_requests', id, 'won', deps);
  } catch (err) {
    console.error('[chooseBuyback] 受付後の動線に失敗:', err instanceof Error ? err.message : err);
  }
  try {
    const { createNotification } = await import('@/lib/notifications');
    await createNotification(user.id, 'system', '買取のお申し込みを受け付けました',
      `${a.year}年 ${a.maker} ${a.model}の買取を受け付けました。担当者から、引き取りの日程と書類についてご連絡します。`, '/dashboard/appraisal', { line: lineAck });
  } catch { /* 通知失敗は無視 */ }
  revalidatePath('/dashboard/appraisal');
}
