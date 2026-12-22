'use server';

import { yenOf } from '@/lib/yen';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { type CaseStatus, CASE_STATUS_LABEL, canCompleteCase, partnerNextStatuses, skillLabel } from '@/lib/cases';
import { getPricingConfig } from '@/lib/settings';
import { computeCaseFee } from '@/lib/matching-fee';
import { createNotification } from '@/lib/notifications';
import { alertOps } from '@/lib/ops-alert';
import { maskContacts } from '@/lib/moderation';

/** ユーザーが加盟店（車のプロ）に直接依頼して案件(Case)を作成。 */
export async function requestPartner(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const dealerId = String(formData.get('dealer_id') ?? '');
  const type = String(formData.get('type') ?? 'other');
  const detail = maskContacts(String(formData.get('detail') ?? ''));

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
    .limit(1)
    .maybeSingle();
  if (existing) redirect('/dashboard/cases?created=1');

  const { error } = await supabase.from('cases').insert({
    type: 'sales',
    source: 'PARTNER',
    status: 'new',
    user_id: user.id,
    partner_id: listing.dealer_id,
    vehicle_id: listing.id,
    title: `${listing.title} の見積・購入相談`,
  });
  if (error) {
    console.error('[cases] 見積相談の保存に失敗:', error.message);
    redirect('/dashboard/cases?error=1');
  }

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

type PartnerCase = { id: string; type: string; source: string; partner_id: string; user_id: string; status: string };

/** 自分の加盟店あての案件だけを返す（依頼者本人や、ほかの加盟店の案件は null）。 */
async function getOwnPartnerCase(supabase: Awaited<ReturnType<typeof createClient>>, caseId: string, userId: string): Promise<PartnerCase | null> {
  const { data: c } = await supabase.from('cases').select('id, type, source, partner_id, user_id, status').eq('id', caseId).maybeSingle();
  const kase = c as PartnerCase | null;
  if (!kase?.partner_id) return null;
  const { data: d } = await supabase.from('dealers').select('id').eq('id', kase.partner_id).eq('owner_id', userId).maybeSingle();
  return d ? kase : null;
}

/** 加盟店オーナーが自社宛案件の状態を更新（受注/辞退/対応/確認待ち）。完了は partnerCompleteCase だけ。 */
export async function partnerSetCaseStatus(caseId: string, status: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const kase = await getOwnPartnerCase(supabase, caseId, user.id);
  // 画面に出している次の状態にだけ進められる（完了への直接変更・完了後の差し戻しはできない）
  if (!kase || !partnerNextStatuses(kase.status).some((n) => n.status === status)) {
    revalidatePath('/dealer/cases');
    return;
  }
  // 案件の受付はアカデミーのステップ1修了が条件（記録の仕組みが動いていない間はロックしない）
  if (status === 'accepted') {
    const { getDealerForUser } = await import('@/lib/dealer');
    const { getDealerAcademy, isLocked } = await import('@/lib/academy-server');
    const ctx = await getDealerForUser(user.id);
    if (ctx && isLocked(await getDealerAcademy(ctx.dealerId), 1)) redirect('/dealer/cases?locked=1');
  }
  // 依頼者のキャンセルなどで先に状態が変わっていたら更新しない
  const { data: moved } = await supabase.from('cases').update({ status, updated_at: new Date().toISOString() })
    .eq('id', caseId).eq('status', kase.status).select('id');
  if (moved?.length) {
    after(() => createNotification(kase.user_id, 'system', 'ご依頼の状況が変わりました', `現在の状況：${CASE_STATUS_LABEL[status as CaseStatus] ?? status}`, '/dashboard/cases')
      .catch((e) => console.error('[cases] 依頼者への通知に失敗:', e instanceof Error ? e.message : e)));
  }
  revalidatePath('/dealer/cases');
  revalidatePath('/dashboard/cases');
}

/**
 * 加盟店が案件を「完了」にし、成約金額からマッチング手数料を確定・請求作成。
 * 手数料は加盟店→本部の成果報酬。請求レコードは service role で作成する。
 */
export async function partnerCompleteCase(caseId: string, formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const amount = yenOf(formData.get('amount'), { required: true, min: 1 });
  if (amount == null) return; // 使えない金額のまま完了・請求しない（画面側で理由を出して止めている）

  const kase = await getOwnPartnerCase(supabase, caseId, user.id);
  // 完了できるのは受注・対応中・確認待ちのみ
  if (!kase || !canCompleteCase(kase.status)) return;

  // 成約金額を記録し完了へ（先に状態が変わっていたら、請求も作らない）
  const { data: done } = await supabase
    .from('cases')
    .update({ status: 'completed', amount, updated_at: new Date().toISOString() })
    .eq('id', caseId).eq('status', kase.status)
    .select('id');
  if (!done?.length) {
    revalidatePath('/dealer/cases');
    return;
  }
  after(() => createNotification(kase.user_id, 'system', 'ご依頼が完了しました', 'ご依頼した内容が完了になりました。詳しくは依頼の一覧をご確認ください。', '/dashboard/cases')
    .catch((e) => console.error('[cases] 依頼者への通知に失敗:', e instanceof Error ? e.message : e)));

  // 全国の加盟店ページからの直接相談（PARTNER）は手数料なし（決定事項）。本部配信などのみ請求を作る。
  try {
    const fee = computeCaseFee(kase.source, kase.type, amount, await getPricingConfig());
    if (fee) {
      const svc = createServiceClient();
      const charge = {
        case_id: kase.id,
        partner_id: kase.partner_id,
        user_id: kase.user_id,
        category: fee.category,
        base_amount: fee.base,
        fee_rate: fee.rate,
        fee_amount: fee.feeExclTax,
        tax: fee.tax,
        total: fee.total,
        updated_at: new Date().toISOString(),
      };
      // 既に請求があるときは、未請求のものだけ金額を直す（請求済み・入金済み・免除は上書きしない）
      const { data: updated, error: upErr } = await svc.from('case_charges').update(charge)
        .eq('case_id', kase.id).eq('status', 'pending').is('statement_id', null).select('id');
      if (upErr) throw new Error(upErr.message);
      if (!updated?.length) {
        const { error } = await svc.from('case_charges').upsert({ ...charge, status: 'pending' }, { onConflict: 'case_id', ignoreDuplicates: true });
        if (error) throw new Error(error.message);
      }
    }
  } catch (e) {
    // 請求作成の失敗は完了操作を妨げない（本部で後追いできるよう記録を残す）
    console.error('[cases] 手数料の請求を作れませんでした:', kase.id, e instanceof Error ? e.message : e);
    after(() => alertOps('手数料の請求を作れませんでした', [`案件ID：${kase.id}`], '/admin/billing'));
  }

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
  const { data: closed } = await supabase.from('cases').update({ status: 'closed', updated_at: new Date().toISOString() })
    .eq('id', caseId).eq('user_id', user.id).neq('status', 'closed').select('partner_id, title');
  const c = closed?.[0] as { partner_id: string | null; title: string | null } | undefined;
  const partnerId = c?.partner_id;
  if (partnerId) {
    after(async () => {
      try {
        const { data: d } = await createServiceClient().from('dealers').select('owner_id').eq('id', partnerId).maybeSingle();
        const ownerId = (d as { owner_id?: string } | null)?.owner_id;
        if (ownerId) await createNotification(ownerId, 'system', '依頼がキャンセルされました', `「${c?.title ?? 'ご依頼'}」は依頼者の操作で終了しました。`, '/dealer/cases');
      } catch (e) {
        console.error('[cases] 加盟店への通知に失敗:', e instanceof Error ? e.message : e);
      }
    });
  }
  revalidatePath('/dashboard/cases');
}
