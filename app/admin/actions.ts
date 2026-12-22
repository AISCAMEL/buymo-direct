'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { adminContext, logAdminAction, logAdminChange } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { recordDealerSaleCommission } from '@/lib/sale-commission';
import { sendEmail, emailLayout, sendKycApprovedEmail } from '@/lib/email';
import { after } from 'next/server';
import { cancelEscrowTx, notifyPaymentHeld } from '@/lib/escrow-service';
import { cancelEscrowContract } from '@/lib/contracts/service';
import { escrowBuyerTotal } from '@/lib/escrow-total';
import { escapeHtml } from '@/lib/ops-alert';
import { createNotification } from '@/lib/notifications';
import { issueDealerForLead } from '@/app/admin/leads/issue-dealer';
import type { ListingStatus, LoanAppStatus, ReportStatus, AnnouncementLevel } from '@/lib/types';

const LOAN_STATUS_JA: Record<LoanAppStatus, string> = {
  submitted: '受付', reviewing: '審査中', approved: '承認', rejected: '否決',
};

/** 出品のモデレーション（非公開/復帰）。 */
export async function adminSetListingStatus(listingId: string, status: ListingStatus) {
  const ctx = await adminContext();
  if (!ctx) return;
  await ctx.supabase.from('listings').update({ status }).eq('id', listingId);
  await logAdminAction(ctx, `listing.status.${status}`, 'listing', listingId);
  revalidatePath('/admin/listings');
  revalidatePath('/admin/listing-checks');
}

/** 出品の削除。 */
export async function adminDeleteListing(listingId: string) {
  const ctx = await adminContext();
  if (!ctx) return;
  // 取引の記録がある出品を消すと、取引・会話・評価もまとめて消えてしまうため、非公開にとどめる
  const { count, error } = await createServiceClient().from('escrow_transactions').select('id', { count: 'exact', head: true }).eq('listing_id', listingId);
  if (error || (count ?? 0) > 0) {
    await ctx.supabase.from('listings').update({ status: 'closed' }).eq('id', listingId);
    await logAdminAction(ctx, 'listing.status.closed', 'listing', listingId, '取引の記録があるため、削除せず非公開にしました');
    revalidatePath('/admin/listings');
    return;
  }
  await ctx.supabase.from('listings').delete().eq('id', listingId);
  await logAdminAction(ctx, 'listing.delete', 'listing', listingId);
  revalidatePath('/admin/listings');
}

/** 取引画面に結果の案内つきで戻る。 */
function escrowBack(error?: string | null): never {
  revalidatePath('/admin/escrow');
  redirect(error ? `/admin/escrow?error=${encodeURIComponent(error)}` : '/admin/escrow');
}

/** 取引を係争中にする。解除したときに戻せるよう、いまの状態を記録しておく。 */
export async function adminDisputeEscrow(escrowId: string) {
  const ctx = await adminContext();
  if (!ctx) return;
  const svc = createServiceClient();
  const { data: tx } = await svc.from('escrow_transactions').select('status, buyer_id, seller_id').eq('id', escrowId).maybeSingle();
  if (!tx || ['completed', 'cancelled', 'disputed'].includes(tx.status)) escrowBack('この取引は、いまの状態では係争にできません');
  const { error: evErr } = await svc.from('escrow_events').insert({
    escrow_id: escrowId, type: 'dispute_opened', actor_role: 'admin', created_by: ctx.userId,
    title: '⚠️ 本部が取引を一時停止しました', body: null, meta: { previous: tx.status },
  });
  if (evErr) escrowBack('記録に失敗したため、変更しませんでした。もう一度お試しください。');
  const { data: ok } = await svc.from('escrow_transactions').update({ status: 'disputed' }).eq('id', escrowId).eq('status', tx.status).select('id').maybeSingle();
  if (!ok) escrowBack('ほかの操作で状態が変わりました。画面を確認してください。');
  await logAdminAction(ctx, 'escrow.status.disputed', 'escrow', escrowId);
  after(() => Promise.all([tx.buyer_id, tx.seller_id].map((u: string) =>
    createNotification(u, 'escrow', '取引を一時停止しました', '本部が内容を確認しています。確認が終わるまでお待ちください。', `/escrow/${escrowId}`).catch(() => {}))));
  revalidatePath(`/escrow/${escrowId}`);
  escrowBack();
}

/** 係争を解除し、係争にする前の状態へ戻す（未入金の取引を先に進めない）。 */
export async function adminResolveDispute(escrowId: string) {
  const ctx = await adminContext();
  if (!ctx) return;
  const svc = createServiceClient();
  const [{ data: tx }, { data: ev }] = await Promise.all([
    svc.from('escrow_transactions').select('status, buyer_id, seller_id, installment_count, installment_1_paid, installment_2_paid').eq('id', escrowId).maybeSingle(),
    svc.from('escrow_events').select('meta').eq('escrow_id', escrowId).eq('type', 'dispute_opened').order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!tx || tx.status !== 'disputed') escrowBack('この取引は係争中ではありません');
  const prev = (ev as { meta?: { previous?: string } } | null)?.meta?.previous;
  // 記録のない古い係争は、カードの入金記録があれば「入金・保全」、なければ「取引開始」に戻す
  const cardPaid = tx.installment_1_paid && (tx.installment_count !== 2 || tx.installment_2_paid);
  const back = prev && ['initiated', 'funds_held', 'inspection', 'title_transfer'].includes(prev) ? prev : cardPaid ? 'funds_held' : 'initiated';
  const { data: ok } = await svc.from('escrow_transactions').update({ status: back }).eq('id', escrowId).eq('status', 'disputed').select('id').maybeSingle();
  if (!ok) escrowBack('ほかの操作で状態が変わりました。画面を確認してください。');
  await logAdminAction(ctx, `escrow.dispute_resolved.${back}`, 'escrow', escrowId);
  after(() => Promise.all([tx.buyer_id, tx.seller_id].map((u: string) =>
    createNotification(u, 'escrow', '取引を再開しました', '本部の確認が終わりました。取引画面からお手続きを続けてください。', `/escrow/${escrowId}`).catch(() => {}))));
  revalidatePath(`/escrow/${escrowId}`);
  escrowBack();
}

/** 本部による取引のキャンセル（カードの返金・出品の公開・当事者への通知まで行う）。 */
export async function adminCancelEscrow(escrowId: string) {
  const ctx = await adminContext();
  if (!ctx) return;
  const r = await cancelEscrowTx(createServiceClient(), escrowId, {
    from: ['initiated', 'funds_held', 'inspection', 'title_transfer', 'disputed'], actorId: ctx.userId, byAdmin: true,
  });
  if (!r.error) {
    await logAdminAction(ctx, 'escrow.status.cancelled', 'escrow', escrowId);
    await cancelEscrowContract(escrowId, `本部:${ctx.userId}`).catch((e) => console.error('[contracts] 契約書の取消に失敗:', e instanceof Error ? e.message : e));
  }
  revalidatePath(`/escrow/${escrowId}`);
  escrowBack(r.error);
}

/** 銀行振込・ローンの入金を確認し、保全（funds_held）に進める（＋当事者へ通知）。 */
export async function adminConfirmBankTransfer(escrowId: string) {
  const ctx = await adminContext();
  if (!ctx) return;

  const svc = createServiceClient();
  const { data: tx } = await svc.from('escrow_transactions').select('*').eq('id', escrowId).maybeSingle();
  if (!tx || tx.status !== 'initiated' || tx.payment_method === 'credit' || !tx.transfer_reported_at) {
    escrowBack('この取引は入金確認の対象ではありません');
  }
  const { data: held } = await svc
    .from('escrow_transactions')
    .update({ status: 'funds_held' })
    .eq('id', escrowId)
    .eq('status', 'initiated')
    .select('id')
    .maybeSingle();
  if (!held) escrowBack('入金確認を保存できませんでした。画面を更新してお試しください。');

  after(() => notifyPaymentHeld(escrowId));
  await logAdminAction(ctx, 'escrow.bank_transfer.confirmed', 'escrow', escrowId, `${escrowBuyerTotal(tx)}円`);
  revalidatePath(`/escrow/${escrowId}`);
  escrowBack();
}

/** ローン仮審査のステータス変更。 */
export async function adminSetLoanStatus(appId: string, status: LoanAppStatus) {
  const ctx = await adminContext();
  if (!ctx) return;

  // 申込者情報を取得して更新
  const { data: app } = await ctx.supabase
    .from('loan_applications')
    .select('email, full_name')
    .eq('id', appId)
    .maybeSingle();
  await ctx.supabase.from('loan_applications').update({ status }).eq('id', appId);
  await logAdminAction(ctx, `loan.status.${status}`, 'loan', appId);

  // 承認/否決は申込者へ通知（ベストエフォート）
  const a = app as { email?: string; full_name?: string } | null;
  if (a?.email && (status === 'approved' || status === 'rejected')) {
    await sendEmail({
      to: a.email,
      subject: `【ローン仮審査】審査結果のお知らせ（${LOAN_STATUS_JA[status]}）`,
      html: emailLayout(
        'ローン仮審査の結果',
        `<p>${a.full_name ?? 'お客'} 様</p>
         <p>お申込みいただいたローン仮審査の結果は <strong>${LOAN_STATUS_JA[status]}</strong> となりました。</p>
         ${status === 'approved'
           ? '<p>詳細は担当者よりご連絡いたします。今しばらくお待ちください。</p>'
           : '<p>誠に恐れ入りますが、今回はご希望に添えませんでした。条件を変えての再申込も可能です。</p>'}`
      ),
    });
  }
  revalidatePath('/admin/loans');
}

/** 通報のステータス変更。 */
export async function adminSetReportStatus(reportId: string, status: ReportStatus) {
  const ctx = await adminContext();
  if (!ctx) return;
  await ctx.supabase.from('reports').update({ status }).eq('id', reportId);
  await logAdminAction(ctx, `report.status.${status}`, 'report', reportId);
  revalidatePath('/admin/reports');
}

/** お知らせを作成（フォーム送信）。 */
export async function adminCreateAnnouncement(formData: FormData) {
  const ctx = await adminContext();
  if (!ctx) return;
  const title = String(formData.get('title') ?? '').trim();
  const body = String(formData.get('body') ?? '').trim();
  const level = String(formData.get('level') ?? 'info') as AnnouncementLevel;
  const pinned = formData.get('pinned') === 'on';
  if (!title || !body) return;

  const { data } = await ctx.supabase
    .from('announcements')
    .insert({ title, body, level, pinned, published: true })
    .select('id')
    .single();
  if (data) await logAdminAction(ctx, 'announcement.create', 'announcement', data.id, title);
  revalidatePath('/admin/announcements');
  revalidatePath('/announcements');
}

/** お知らせの公開/非公開を切替。 */
export async function adminSetAnnouncementPublished(id: string, published: boolean) {
  const ctx = await adminContext();
  if (!ctx) return;
  await ctx.supabase.from('announcements').update({ published }).eq('id', id);
  await logAdminAction(ctx, `announcement.${published ? 'publish' : 'unpublish'}`, 'announcement', id);
  revalidatePath('/admin/announcements');
  revalidatePath('/announcements');
}

/** お知らせを削除。 */
export async function adminDeleteAnnouncement(id: string) {
  const ctx = await adminContext();
  if (!ctx) return;
  await ctx.supabase.from('announcements').delete().eq('id', id);
  await logAdminAction(ctx, 'announcement.delete', 'announcement', id);
  revalidatePath('/admin/announcements');
  revalidatePath('/announcements');
}

/** お知らせのピン留めを切替。 */
export async function adminSetAnnouncementPinned(id: string, pinned: boolean) {
  const ctx = await adminContext();
  if (!ctx) return;
  await ctx.supabase.from('announcements').update({ pinned }).eq('id', id);
  await logAdminAction(ctx, `announcement.${pinned ? 'pin' : 'unpin'}`, 'announcement', id);
  revalidatePath('/admin/announcements');
  revalidatePath('/announcements');
}

/** 本人確認の結果を反映する。書類・会員の状態とも、本人以外は書き換えられない決まりのため、本部の権限（service role）で保存する。 */
async function saveKycDecision(userId: string, docId: string, submittedAt: string, status: 'verified' | 'rejected', note: string | null): Promise<string | null> {
  const svc = createServiceClient();
  const now = new Date().toISOString();
  // 審査した書類と同じ提出分だけを確定する（審査中に出し直された書類を、見ないまま承認しない）
  const { data: doc, error } = await svc.from('kyc_documents')
    .update({ status, reviewed_at: now, note })
    .eq('id', docId).eq('user_id', userId).eq('status', 'pending').eq('submitted_at', submittedAt)
    .select('id').maybeSingle();
  if (error) return '保存に失敗しました。もう一度お試しください。';
  if (!doc) return '書類が出し直されたか、すでに審査済みです。画面を更新してご確認ください。';
  const { data: prof, error: pErr } = await svc.from('profiles')
    .update({ kyc_status: status, kyc_verified_at: status === 'verified' ? now : null })
    .eq('id', userId).select('id').maybeSingle();
  if (pErr || !prof) {
    await svc.from('kyc_documents').update({ status: 'pending', reviewed_at: null, note: null }).eq('id', docId);
    return '会員の状態を更新できませんでした。もう一度お試しください。';
  }
  return null;
}

function kycBack(error: string | null): never {
  revalidatePath('/admin/kyc');
  redirect(error ? `/admin/kyc?error=${encodeURIComponent(error)}` : '/admin/kyc');
}

/** 本人確認の書類を承認する（人が書類を見て行う）。 */
export async function adminApproveKyc(userId: string, docId: string, submittedAt: string) {
  const ctx = await adminContext();
  if (!ctx) return;
  const error = await saveKycDecision(userId, docId, submittedAt, 'verified', null);
  if (error) kycBack(error);

  // 初回承認時のみ 100 ポイントを付与
  try {
    const service = createServiceClient();
    const { data: given } = await service.from('point_transactions').select('id').eq('user_id', userId).in('reason', ['kyc_verified', 'kyc_auto_approved']).limit(1);
    if (!given?.length) {
      const { data: existing } = await service.from('user_points').select('points').eq('user_id', userId).maybeSingle();
      const currentPoints = (existing as { points?: number } | null)?.points ?? 0;
      await service.from('user_points')
        .upsert({ user_id: userId, points: currentPoints + 100, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      await service.from('point_transactions').insert({ user_id: userId, amount: 100, reason: 'kyc_verified', ref_id: docId });
    }
  } catch { /* ポイント付与の失敗は本人確認の承認を妨げない */ }

  await logAdminAction(ctx, 'kyc.approve', 'user', userId);
  after(async () => {
    try {
      await createNotification(userId, 'kyc', '本人確認が完了しました', 'ご購入・ご売却のお手続きに進めるようになりました。', '/dashboard/kyc');
      const { data } = await createServiceClient().auth.admin.getUserById(userId);
      if (data?.user?.email) await sendKycApprovedEmail(data.user.email);
    } catch (e) { console.error('[kyc] 承認のお知らせに失敗:', e instanceof Error ? e.message : e); }
  });
  kycBack(null);
}

/** 本人確認の書類を差し戻す。理由は本人に伝わる。 */
export async function adminRejectKyc(userId: string, docId: string, submittedAt: string, note: string) {
  const ctx = await adminContext();
  if (!ctx) return;
  const reason = note.trim().slice(0, 300);
  if (!reason) kycBack('差し戻す理由を入力してください（ご本人に伝わります）');
  const error = await saveKycDecision(userId, docId, submittedAt, 'rejected', reason);
  if (error) kycBack(error);

  await logAdminAction(ctx, 'kyc.reject', 'user', userId, reason);
  after(async () => {
    try {
      await createNotification(userId, 'kyc', '本人確認の書類をもう一度ご提出ください', `理由：${reason}`, '/dashboard/kyc');
      const { data } = await createServiceClient().auth.admin.getUserById(userId);
      if (data?.user?.email) {
        await sendEmail({
          to: data.user.email,
          subject: '【BUYMO】本人確認の書類をもう一度ご提出ください',
          html: emailLayout('本人確認の書類について', `<p>ご提出いただいた書類では確認ができませんでした。</p><p>理由：${escapeHtml(reason)}</p><p>マイページの「本人確認」から、もう一度ご提出をお願いします。</p>`),
        });
      }
    } catch (e) { console.error('[kyc] 差し戻しのお知らせに失敗:', e instanceof Error ? e.message : e); }
  });
  kycBack(null);
}

/** マッチング手数料の請求ステータスを変更（請求済み/入金済み/免除/取消）。 */
export async function adminSetChargeStatus(chargeId: string, status: string) {
  const ctx = await adminContext();
  if (!ctx) return;

  // 書き込みは service role（case_charges は参照のみの RLS）
  const service = createServiceClient();
  await service
    .from('case_charges')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', chargeId);

  await logAdminAction(ctx, `charge.status.${status}`, 'case_charge', chargeId);
  revalidatePath('/admin/billing');
}

/**
 * リードを加盟店として発行（承認済みで作成）。プロ・相談の申込（従来の画面）で使う。
 * 加盟店・掲載店の申込は段取り（app/admin/leads/actions.ts の adminLeadStep の issue）から発行する。
 * リードにログインユーザーが紐づいている場合のみ発行可能（owner が必要）。
 */
export async function adminConvertLeadToDealer(leadId: string): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;

  const { data: lead } = await ctx.supabase.from('dealer_leads').select('*').eq('id', leadId).maybeSingle();
  const l = lead as { user_id?: string | null; name?: string | null; phone?: string | null; business_type_wish?: string | null; note?: string | null } | null;
  if (!l) return;
  if (!l.user_id) {
    // 会員登録がないと加盟店（owner）を作成できない。note 列はマイグレーション 20240812 で追加。
    // 列がまだ無い環境でも status は更新する（以前は note を書く update ごと失敗していた）。
    const now = new Date().toISOString();
    const withNote = { status: 'contacted', note: (l.note ? l.note + ' / ' : '') + '発行にはご本人の会員登録が必要', updated_at: now };
    const { error } = await ctx.supabase.from('dealer_leads').update(withNote).eq('id', leadId);
    if (error) await ctx.supabase.from('dealer_leads').update({ status: 'contacted', updated_at: now }).eq('id', leadId);
    revalidatePath('/admin/leads');
    redirect(`/admin/leads?error=${encodeURIComponent('発行には、ご本人の会員登録が必要です。申込と同じメールアドレスでの登録をご案内ください。')}`);
  }

  const issued = await issueDealerForLead(l);
  if (!issued.ok) redirect(`/admin/leads?error=${encodeURIComponent(issued.error)}`);

  await ctx.supabase.from('dealer_leads').update({ status: 'converted', updated_at: new Date().toISOString() }).eq('id', leadId);
  await logAdminAction(ctx, 'lead.convert', 'dealer_lead', leadId, issued.dealerId ?? undefined);
  revalidatePath('/admin/leads');
}

/** 加盟店・プロ希望リードのステータスを変更。 */
export async function adminSetLeadStatus(leadId: string, status: string) {
  const ctx = await adminContext();
  if (!ctx) return;
  await ctx.supabase.from('dealer_leads').update({ status, updated_at: new Date().toISOString() }).eq('id', leadId);
  await logAdminAction(ctx, `lead.status.${status}`, 'dealer_lead', leadId);
  revalidatePath('/admin/leads');
}

/** 買取オファー・ローンチの手動制御（stopped=停止 / active=再開）。 */
export async function adminSetLeadCampaign(leadId: string, campaignStatus: 'active' | 'stopped') {
  const ctx = await adminContext();
  if (!ctx) return;
  await ctx.supabase
    .from('dealer_leads')
    .update({ campaign_status: campaignStatus, updated_at: new Date().toISOString() })
    .eq('id', leadId);
  await logAdminAction(ctx, `lead.campaign.${campaignStatus}`, 'dealer_lead', leadId);
  revalidatePath('/admin/leads');
}

/** 有料会員の申込を承認（member_tier=paid）／却下。 */
export async function adminDecideMembership(appId: string, approve: boolean) {
  const ctx = await adminContext();
  if (!ctx) return;
  const { data: app } = await ctx.supabase.from('membership_applications').select('user_id').eq('id', appId).maybeSingle();
  const userId = (app as { user_id?: string } | null)?.user_id;
  const now = new Date().toISOString();
  const { error } = await ctx.supabase
    .from('membership_applications')
    .update({ status: approve ? 'approved' : 'rejected', decided_by: ctx.userId, decided_at: now, updated_at: now })
    .eq('id', appId);
  if (error) return;
  if (approve && userId) {
    await createServiceClient().from('profiles').update({ member_tier: 'paid' }).eq('id', userId);
  }
  await logAdminAction(ctx, `membership.${approve ? 'approve' : 'reject'}`, 'user', userId ?? appId);
  if (userId) {
    await createNotification(userId, 'system', '有料会員のお申し込みの結果', approve ? '承認されました。有料会員としてご利用いただけます。' : '今回は承認されませんでした。', '/membership')
      .catch((e) => console.error('[membership] 結果の通知に失敗:', e instanceof Error ? e.message : e));
  }
  revalidatePath('/admin/members');
}

/** 会員の有料/無料を切替。 */
export async function adminSetMemberTier(userId: string, tier: string) {
  const ctx = await adminContext();
  if (!ctx) return;
  const t = tier === 'paid' ? 'paid' : 'free';
  const { data: old } = await ctx.supabase.from('profiles').select('member_tier').eq('id', userId).maybeSingle();
  await createServiceClient().from('profiles').update({ member_tier: t }).eq('id', userId);
  await logAdminChange(ctx, `member.tier.${t}`, 'user', userId, { member_tier: (old as { member_tier?: string } | null)?.member_tier ?? 'free' }, { member_tier: t });
  revalidatePath('/admin/leads');
  revalidatePath('/admin/members');
}

/** 販売手数料（成果報酬）の請求ステータスを変更。 */
export async function adminSetSaleCommissionStatus(commissionId: string, status: string) {
  const ctx = await adminContext();
  if (!ctx) return;
  const service = createServiceClient();
  await service
    .from('sale_commissions')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', commissionId);
  await logAdminAction(ctx, `sale_commission.status.${status}`, 'sale_commission', commissionId);
  revalidatePath('/admin/billing');
}
