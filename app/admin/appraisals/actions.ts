'use server';

import { revalidatePath } from 'next/cache';
import { isAdminUser } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { sendAppraisalResultEmail } from '@/lib/email';
import { buybackPriceOf } from '@/lib/buyback';

/** 正式査定に確定金額を入力し、ステータスを更新（完了時は結果メール送信）。 */
export async function updateAppraisalQuote(formData: FormData): Promise<void> {
  if (!(await isAdminUser())) return;

  const id = String(formData.get('id') ?? '');
  const low = Number(formData.get('price_low'));
  const high = Number(formData.get('price_high'));
  const status = String(formData.get('status') ?? 'completed');
  if (!id) return;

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
  if (status === 'completed' && row?.contact_email && Number.isFinite(low) && Number.isFinite(high)) {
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
    .select('id, user_id, listing_id, maker, model, year, mileage_km, prefecture, price_low, price_high, ai_price_low, ai_price_high')
    .eq('id', id)
    .maybeSingle();
  const a = data as {
    user_id: string | null; listing_id: string | null;
    maker: string | null; model: string | null; year: number | null; mileage_km: number | null; prefecture: string | null;
    price_low: number | null; price_high: number | null; ai_price_low: number | null; ai_price_high: number | null;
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
    buyback_price: buybackPriceOf(low, high),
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
