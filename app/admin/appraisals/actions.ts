'use server';

import { yenOf } from '@/lib/yen';
import { syncInquiryStatus } from '@/lib/leads/pipeline';
import { revalidatePath } from 'next/cache';
import { isAdminUser } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { sendAppraisalResultEmail, sendAppraisalQuoteEmail } from '@/lib/email';
import { createNotification } from '@/lib/notifications';
import { hqQuote, parseQuote, quoteSummary } from '@/lib/hq-pricing';
import { guaranteeOf } from '@/lib/buyback';
import { validRange } from '@/lib/appraisal-display';

/** 正式査定に確定金額を入力し、ステータスを更新（完了時は結果メール送信）。 */
export async function updateAppraisalQuote(formData: FormData): Promise<void> {
  if (!(await isAdminUser())) return;

  const id = String(formData.get('id') ?? '');
  const low = yenOf(formData.get('price_low')) ?? 0;
  const high = yenOf(formData.get('price_high')) ?? 0;
  const status = String(formData.get('status') ?? 'completed');
  if (!id) return;
  // 下限と上限が逆の金額は保存しない（お客様の画面で「¥高〜¥低」と出ないように。quoteAppraisal と同じ扱い）
  if (low > 0 && high > 0 && low > high) return;

  const patch: Record<string, unknown> = { status };
  if (Number.isFinite(low) && low > 0) patch.price_low = Math.round(low);
  if (Number.isFinite(high) && high > 0) patch.price_high = Math.round(high);
  if (status === 'completed') patch.completed_at = new Date().toISOString();

  const service = createServiceClient();
  const { data } = await service
    .from('appraisal_requests')
    .update(patch)
    .eq('id', id)
    .select('maker, model, year, contact_email')
    .maybeSingle();

  // 完了かつメールがあれば結果を送信
  const row = data as { maker: string; model: string; year: number; contact_email: string | null } | null;
  // 金額が空欄・0円のときは結果メールを送らない（「¥0〜¥0」のメールを出さない）
  if (status === 'completed' && row?.contact_email && validRange(low, high)) {
    try {
      await sendAppraisalResultEmail(row.contact_email, {
        maker: row.maker,
        model: row.model,
        year: row.year,
        priceLow: Math.round(low),
        priceHigh: Math.round(high),
      });
    } catch {
      /* メール失敗は無視 */
    }
  }

  revalidatePath('/admin/appraisals');
}

/** 正式査定を買取保証審査（buyback_requests）へ送る。価格は確定額→AI概算の順。重複送信は無効。 */
export async function sendAppraisalToBuyback(formData: FormData): Promise<void> {
  if (!(await isAdminUser())) return;

  const id = String(formData.get('id') ?? '');
  if (!id) return;

  const service = createServiceClient();
  const { data } = await service
    .from('appraisal_requests')
    .select('id, user_id, listing_id, maker, model, year, mileage_km, prefecture, price_low, price_high, ai_price_low, ai_price_high, hq_guarantee')
    .eq('id', id)
    .maybeSingle();
  const a = data as {
    user_id: string | null; listing_id: string | null;
    maker: string | null; model: string | null; year: number | null; mileage_km: number | null; prefecture: string | null;
    price_low: number | null; price_high: number | null; ai_price_low: number | null; ai_price_high: number | null; hq_guarantee: number | null;
  } | null;
  if (!a || !a.maker || !a.model || a.year == null || a.mileage_km == null) return;

  const hasFixed = a.price_low != null && a.price_high != null && a.price_low > 0 && a.price_high > 0;
  const low = hasFixed ? a.price_low : a.ai_price_low;
  const high = hasFixed ? a.price_high : a.ai_price_high;
  if (low == null || high == null || low <= 0 || high <= 0) return;

  // 送信済みなら何もしない（appraisal_id の一意制約でも担保）
  const { data: existing, error: checkError } = await service
    .from('buyback_requests')
    .select('id')
    .eq('appraisal_id', id)
    .maybeSingle();
  if (checkError) {
    console.error('[sendAppraisalToBuyback] check failed:', checkError.message);
    return;
  }
  if (existing) return;

  const { error } = await service.from('buyback_requests').insert({
    appraisal_id: id,
    listing_id: a.listing_id ?? null,
    seller_id: a.user_id ?? null,
    maker: a.maker,
    model: a.model,
    year: a.year,
    mileage_km: a.mileage_km,
    ai_price_min: Math.round(low),
    ai_price_max: Math.round(high),
    // お客様に提示した買取保証額があれば、その金額を使う
    buyback_price: guaranteeOf(a, low, high),
    from_pref: a.prefecture ?? null,
    status: 'pending',
  });
  if (error) {
    console.error('[sendAppraisalToBuyback] insert failed:', error.message);
    return;
  }

  revalidatePath('/admin/appraisals');
  revalidatePath('/admin/buyback');
}

// ───────── 本部プライシング（AI査定 → 詳しい情報で見直し → 提示） ─────────

type PricingSource = {
  id: string; user_id: string | null; maker: string; model: string; year: number; mileage_km: number;
  prefecture: string | null; condition: string; grade: string | null; color: string | null;
  shaken_until: string | null; repair_detail: string | null; equipment: string | null;
  contact_email: string | null; ai_price_low: number | null; ai_price_high: number | null;
};

const carName = (a: { year: number; maker: string; model: string }) => `${a.year}年 ${a.maker} ${a.model}`;

/** 車検満了日の文字列から「あり／なし」を推定（読めなければ未指定）。 */
function shakenOf(v: string | null): 'valid' | 'none' | undefined {
  if (!v) return undefined;
  if (/なし|切れ|無/.test(v)) return 'none';
  const m = v.match(/(\d{4})\D+(\d{1,2})/);
  if (!m) return undefined;
  const end = new Date(Number(m[1]), Number(m[2]), 0);
  return end.getTime() >= Date.now() ? 'valid' : 'none';
}

/** 修復歴の記入から「あり／なし」を推定。 */
function accidentOf(v: string | null): 'none' | 'repaired' | undefined {
  if (!v || !v.trim()) return undefined;
  return /^(なし|無し|無|ない|no|-)$/i.test(v.trim()) ? 'none' : 'repaired';
}

/** 詳しい情報（グレード・色・車検・修復歴・地域）でAI再査定し、下書きとして保存。受付中なら「査定中」にする（提示済み・終了の案件は、お客様の画面を変えない）。 */
export async function reassessAppraisal(formData: FormData): Promise<void> {
  if (!(await isAdminUser())) return;
  const id = String(formData.get('id') ?? '');
  if (!id) return;

  const service = createServiceClient();
  const { data } = await service.from('appraisal_requests').select('*').eq('id', id).maybeSingle();
  const a = data as (PricingSource & { status: string }) | null;
  if (!a) return;

  const { valuate } = await import('@/lib/valuation');
  const r = await valuate({
    maker: a.maker,
    model: a.model && a.model !== '(未指定)' ? a.model : undefined,
    year: a.year,
    mileageKm: a.mileage_km,
    condition: a.condition || 'good',
    shaken: shakenOf(a.shaken_until),
    accident: accidentOf(a.repair_detail),
    grade: a.grade ?? undefined,
    color: a.color ?? undefined,
    region: a.prefecture && a.prefecture !== '(未指定)' ? a.prefecture : undefined,
  });

  const { error } = await service.from('appraisal_requests').update({
    hq_suggested: {
      lower: r.lower, upper: r.upper, est: r.est, retailEst: r.retailEst,
      source: r.source, confidence: r.confidence, comment: r.marketComment ?? r.reasoning ?? null,
      at: new Date().toISOString(),
    },
    ...(a.status === 'pending' ? { status: 'in_review' } : {}),
  }).eq('id', id);
  if (error) {
    console.error('[reassessAppraisal]', error.message);
    return;
  }
  if (a.status === 'pending' || a.status === 'in_review') await syncInquiryStatus('appraisal_requests', id, 'in_review');
  revalidatePath('/admin/appraisals');
}

/** 「本部で査定中」をお客さまに知らせる（状態を査定中にする）。 */
export async function markAppraisalInReview(formData: FormData): Promise<void> {
  if (!(await isAdminUser())) return;
  const id = String(formData.get('id') ?? '');
  if (!id) return;
  const service = createServiceClient();
  const { data } = await service.from('appraisal_requests').update({ status: 'in_review' }).eq('id', id)
    .select('user_id, maker, model, year').maybeSingle();
  const a = data as { user_id: string | null; maker: string; model: string; year: number } | null;
  if (a?.user_id) {
    try {
      await createNotification(a.user_id, 'system', '担当者が査定中です',
        `${carName(a)}の情報と写真を、担当者が確認しています。金額が決まりしだいお知らせします。`, '/dashboard/appraisal');
    } catch { /* 通知失敗は無視 */ }
  }
  await syncInquiryStatus('appraisal_requests', id, 'in_review');
  revalidatePath('/admin/appraisals');
}

/** 本部が見直した4つの価格を保存して提示（査定完了）。LINE・マイページ・メールでお知らせ。 */
export async function quoteAppraisal(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  if (!(await isAdminUser())) return { ok: false, error: '管理者としてログインし直してください' };
  const id = String(formData.get('id') ?? '');
  const p = parseQuote((k) => formData.get(k));
  if (!p.ok) return { ok: false, error: p.error };
  const { market, direct, low, high, guarantee } = p.value;
  const comment = String(formData.get('hq_comment') ?? '').trim().slice(0, 1000) || null;
  if (!id) return { ok: false, error: '査定が見つかりません。画面を再読み込みしてください' };

  const service = createServiceClient();
  const now = new Date().toISOString();
  const { data, error } = await service.from('appraisal_requests').update({
    hq_market: market,
    hq_direct: direct,
    hq_guarantee: guarantee,
    hq_comment: comment,
    price_low: low,
    price_high: high,
    status: 'completed',
    completed_at: now,
    quoted_at: now,
  }).eq('id', id).select('*').maybeSingle();
  if (error) {
    console.error('[quoteAppraisal]', error.message);
    return { ok: false, error: '保存できませんでした。時間をおいてもう一度お試しください' };
  }
  // 一元管理：査定額提示（返信待ち）→ 2日・5日後に声かけ、7日で社内リマインド。成約・見送りにすると止まる
  await syncInquiryStatus('appraisal_requests', id, 'quoted');
  const a = data as (PricingSource & Parameters<typeof hqQuote>[0]) | null;
  const q = a ? hqQuote(a) : null;
  if (a && q) {
    const car = carName(a);
    if (a.user_id) {
      try {
        await createNotification(a.user_id, 'system', '担当者の査定結果が届きました', quoteSummary(car, q), '/dashboard/appraisal');
      } catch { /* 通知失敗は無視 */ }
    }
    if (a.contact_email) {
      try {
        await sendAppraisalQuoteEmail(a.contact_email, {
          car, ...q,
          initialAi: a.ai_price_low && a.ai_price_high ? { low: a.ai_price_low, high: a.ai_price_high } : null,
        });
      } catch { /* メール失敗は無視 */ }
    }
  }
  revalidatePath('/admin/appraisals');
  revalidatePath('/dashboard/appraisal');
  return { ok: true };
}
