'use server';

import { yenOf } from '@/lib/yen';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { skillLabel } from '@/lib/cases';
import { getPricingConfig } from '@/lib/settings';
import { computeMatchingFee } from '@/lib/matching-fee';
import { tierFee } from '@/lib/pricing-config';
import { createNotification } from '@/lib/notifications';

/** ユーザーが加盟店（車のプロ）に直接依頼して案件(Case)を作成。 */
export async function requestPartner(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const dealerId = String(formData.get('dealer_id') ?? '');
  const type = String(formData.get('type') ?? 'other');
  const detail = String(formData.get('detail') ?? '').trim();

  if (!user) redirect(`/login?redirect=/dealers/${dealerId}`);
  if (!dealerId) return;

  // 加盟店の存在確認（承認済みのみ）
  const { data: dealer } = await supabase.from('dealers').select('id, name, status').eq('id', dealerId).maybeSingle();
  if (!dealer || (dealer as { status?: string }).status !== 'approved') return;

  await supabase.from('cases').insert({
    type,
    source: 'PARTNER',
    status: 'new',
    user_id: user.id,
    partner_id: dealerId,
    title: `${skillLabel(type)}のご依頼`,
    detail: detail || null,
  });

  revalidatePath('/dashboard/cases');
  redirect('/dashboard/cases?created=1');
}

/** 買い手が販売店の車両について見積・購入を相談（案件を作成し加盟店へ通知）。 */
export async function requestVehicleQuote(listingId: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/listings/${listingId}`);

  const { data: l } = await supabase
    .from('listings')
    .select('id, title, seller_id, dealer_id, status')
    .eq('id', listingId)
    .maybeSingle();
  const listing = l as { id: string; title: string; seller_id: string; dealer_id: string | null; status: string } | null;
  if (!listing || !listing.dealer_id) return;         // 販売店の車のみ
  if (listing.seller_id === user.id) return;          // 自分の出品は不可

  // 重複防止：同じ車で進行中の依頼があれば既存へ
  const { data: existing } = await supabase
    .from('cases')
    .select('id')
    .eq('user_id', user.id)
    .eq('vehicle_id', listing.id)
    .not('status', 'in', '(closed,declined)')
    .maybeSingle();
  if (existing) redirect('/dashboard/cases?created=1');

  await supabase.from('cases').insert({
    type: 'sales',
    source: 'PARTNER',
    status: 'new',
    user_id: user.id,
    partner_id: listing.dealer_id,
    vehicle_id: listing.id,
    title: `${listing.title} の見積・購入相談`,
  });

  // 加盟店オーナーへ通知
  const { data: dealer } = await supabase.from('dealers').select('owner_id').eq('id', listing.dealer_id).maybeSingle();
  const ownerId = (dealer as { owner_id?: string } | null)?.owner_id;
  if (ownerId) {
    createNotification(ownerId, 'system', '見積・購入の相談が届きました', `「${listing.title}」への相談が届きました。`, '/dealer/cases')
      .catch(() => {});
  }

  revalidatePath('/dashboard/cases');
  redirect('/dashboard/cases?created=1');
}

/** 加盟店オーナーが自社宛案件の状態を更新（受注/辞退/対応/完了）。 */
export async function partnerSetCaseStatus(caseId: string, status: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  // 案件の受付はアカデミーのステップ1修了が条件（記録の仕組みが動いていない間はロックしない）
  if (status === 'accepted') {
    const { getDealerForUser } = await import('@/lib/dealer');
    const { getDealerAcademy, isLocked } = await import('@/lib/academy-server');
    const ctx = await getDealerForUser(user.id);
    if (ctx && isLocked(await getDealerAcademy(ctx.dealerId), 1)) redirect('/dealer/cases?locked=1');
  }
  // RLS（cases_partner_update）で自社宛のみ許可される
  await supabase.from('cases').update({ status, updated_at: new Date().toISOString() }).eq('id', caseId);
  revalidatePath('/dealer/cases');
}

/**
 * 加盟店が案件を「完了」にし、成約金額からマッチング手数料を確定・請求作成。
 * 手数料は加盟店→本部の成果報酬。請求レコードは service role で作成する。
 */
export async function partnerCompleteCase(caseId: string, formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const amount = yenOf(formData.get('amount'), { required: true });
  if (amount == null) return; // 使えない金額のまま完了・請求しない（画面側で理由を出して止めている）

  // 自社宛の案件のみ取得可（RLS: cases_partner_read）
  const { data: c } = await supabase
    .from('cases')
    .select('id, type, source, partner_id, user_id, status')
    .eq('id', caseId)
    .maybeSingle();
  const kase = c as { id: string; type: string; source: string; partner_id: string | null; user_id: string; status: string } | null;
  if (!kase) return;
  // 完了できるのは対応中/確認待ちのみ
  if (!['in_progress', 'awaiting', 'accepted'].includes(kase.status)) return;

  // 成約金額を記録し完了へ（RLS: cases_partner_update）
  await supabase
    .from('cases')
    .update({ status: 'completed', amount, updated_at: new Date().toISOString() })
    .eq('id', caseId);

  // 全国の加盟店ページからの直接相談（PARTNER）は手数料なし（決定事項）。本部配信などのみ請求を作る。
  if (kase.source !== 'PARTNER') try {
    const cfg = await getPricingConfig();
    // 本部からの紹介案件（HQ）は買取額の価格帯ごとの紹介料（税別）。それ以外は従来のマッチング手数料。
    const fee = kase.source === 'HQ'
      ? (() => {
          const feeExclTax = tierFee(amount, cfg.hqReferralFeeTiers);
          const tax = Math.round(feeExclTax * (cfg.matchingFeeTaxRate ?? 0.1));
          return { category: '本部紹介料', rate: 0, base: amount, feeExclTax, tax, total: feeExclTax + tax, minApplied: false };
        })()
      : computeMatchingFee(kase.type, amount, cfg);
    const svc = createServiceClient();
    const now = new Date().toISOString();
    await svc.from('case_charges').upsert(
      {
        case_id: kase.id,
        partner_id: kase.partner_id,
        user_id: kase.user_id,
        category: fee.category,
        base_amount: fee.base,
        fee_rate: fee.rate,
        fee_amount: fee.feeExclTax,
        tax: fee.tax,
        total: fee.total,
        status: 'pending',
        updated_at: now,
      },
      { onConflict: 'case_id' }
    );
  } catch { /* 請求作成の失敗は完了操作を妨げない（本部で後追い可能） */ }

  revalidatePath('/dealer/cases');
  revalidatePath('/dealer/billing');
  revalidatePath('/dashboard/cases');
}

/**
 * 案件のチャットを開く（なければ作成）。依頼者と加盟店オーナーの1スレッド。
 * 既存 conversations 基盤を再利用し、case_id で案件に紐づける。
 * どちらの当事者からも開始できるよう作成は service role で行う。
 */
export async function openCaseConversation(caseId: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // 案件取得（RLS: 依頼者 or 自社宛の加盟店オーナーのみ読める）
  const { data: c } = await supabase
    .from('cases')
    .select('id, user_id, partner_id, vehicle_id')
    .eq('id', caseId)
    .maybeSingle();
  const kase = c as { id: string; user_id: string; partner_id: string | null; vehicle_id: string | null } | null;
  if (!kase || !kase.partner_id) return;

  // 加盟店オーナーIDを解決
  const { data: dealer } = await supabase.from('dealers').select('owner_id').eq('id', kase.partner_id).maybeSingle();
  const sellerId = (dealer as { owner_id?: string } | null)?.owner_id;
  if (!sellerId) return;

  // 当事者（依頼者 or 加盟店オーナー）のみ
  if (user.id !== kase.user_id && user.id !== sellerId) return;

  const svc = createServiceClient();
  const { data: existing } = await svc.from('conversations').select('id').eq('case_id', caseId).maybeSingle();
  let convId = (existing as { id?: string } | null)?.id;
  if (!convId) {
    const { data: created } = await svc
      .from('conversations')
      .insert({
        case_id: caseId,
        listing_id: kase.vehicle_id ?? null,
        buyer_id: kase.user_id,
        seller_id: sellerId,
      })
      .select('id')
      .single();
    convId = (created as { id?: string } | null)?.id;
  }

  if (convId) redirect(`/messages/${convId}`);
}

/** 依頼者が案件をキャンセル（終了）。 */
export async function cancelCase(caseId: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from('cases').update({ status: 'closed', updated_at: new Date().toISOString() }).eq('id', caseId).eq('user_id', user.id);
  revalidatePath('/dashboard/cases');
}
