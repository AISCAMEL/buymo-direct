'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { isCardAllowed, CARD_MAX_YEN } from '@/lib/constants';
import { getPricingConfig } from '@/lib/settings';
import { createSquarePayment, escrowNote, isSquareConfigured, squareKey } from '@/lib/square';
import type { EscrowStatus, TitleTransferOption, PaymentMethod } from '@/lib/types';
import { ESCROW_NEXT_ACTION } from '@/lib/escrow';
import { escrowBuyerTotal, escrowSubtotal } from '@/lib/escrow-total';
import {
  applyCoupon, cancelEscrowTx, isPendingPayment, notifyEscrowStarted, notifyPaymentHeld, PENDING_PREFIX, recalcEscrow, releaseCoupon, startEscrow,
} from '@/lib/escrow-service';
import { dealKycBlock } from '@/lib/kyc-gate';
import { cancelEscrowContract, escrowContractGate } from '@/lib/contracts/service';
import { judgeTitleTransfer } from '@/lib/title-region';
import { isKeiBody, titleOptionOf, titleServiceFee, type TitleService } from '@/lib/title-service';
import { warrantyFeesFor } from '@/lib/warranty-check';
import { alertOps, escapeHtml } from '@/lib/ops-alert';
import { maskContacts } from '@/lib/moderation';
import { dispatchWebhook } from '@/lib/dealer';
import { recordDealerSaleCommission } from '@/lib/sale-commission';
import { sendDealCompletedEmail } from '@/lib/email';
import { createNotification } from '@/lib/notifications';
import { grantPersonalCoupon } from '@/lib/coupons-grant';

type Result = { error: string | null };

/** 入金前（initiated）の取引を、買主本人として取得する。申告・入金が始まったあとは内容を変えられない。 */
async function editableTx(escrowId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: '未ログインです' } as const;
  const svc = createServiceClient();
  const { data: tx } = await svc.from('escrow_transactions').select('*').eq('id', escrowId).maybeSingle();
  if (!tx || tx.buyer_id !== user.id) return { error: '取引が見つかりません' } as const;
  if (tx.status !== 'initiated') return { error: 'お支払い後は変更できません' } as const;
  if (tx.transfer_reported_at) return { error: 'お支払いの申告後は変更できません。間違えた場合は運営へご連絡ください。' } as const;
  if (tx.installment_1_paid || tx.installment_2_paid || isPendingPayment(tx.square_payment_id)) return { error: 'お支払いの途中は変更できません' } as const;
  return { svc, tx, user, error: null } as const;
}

/** 会話からエスクロー取引を作成（買主のみ）。出品は「商談中」に更新。 */
export async function createEscrow(conversationId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/messages/${conversationId}`);

  const { data: conv } = await supabase
    .from('conversations')
    .select('id, listing_id, buyer_id, seller_id')
    .eq('id', conversationId)
    .maybeSingle();
  if (!conv || conv.buyer_id !== user.id || !conv.listing_id) redirect(`/messages/${conversationId}`);

  const svc = createServiceClient();
  const block = await dealKycBlock(svc, { buyerId: conv.buyer_id, sellerId: conv.seller_id, listingId: conv.listing_id, viewerId: user.id });
  // 開始は本人の確認だけで進める。お支払いは双方の確認が済むまで止まる（取引画面で案内）
  if (block?.self) redirect(`/messages/${conversationId}?blocked=kyc`);

  const res = await startEscrow(svc, {
    listingId: conv.listing_id, conversationId, buyerId: conv.buyer_id, sellerId: conv.seller_id,
  });
  if ('error' in res) redirect(`/messages/${conversationId}?blocked=unavailable`);
  if (res.created) after(() => notifyEscrowStarted(res.escrowId, user.id));
  redirect(`/escrow/${res.escrowId}`);
}

const ORDER: EscrowStatus[] = ['initiated', 'funds_held', 'inspection', 'title_transfer', 'completed'];

/**
 * ステップを1つ進める（当事者のみ）。完了時は出品を sold に更新。
 * expected は画面を開いたときの状態。二度押しや同時操作で2段階進むのを防ぐ。
 */
export async function advanceEscrow(escrowId: string, expected: EscrowStatus) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const svc = createServiceClient();
  const { data: tx } = await svc
    .from('escrow_transactions')
    .select('id, status, listing_id, buyer_id, seller_id, amount')
    .eq('id', escrowId)
    .maybeSingle();
  if (!tx || (tx.buyer_id !== user.id && tx.seller_id !== user.id)) redirect('/messages');

  // この段階で操作してよい役割か（UI だけでなくサーバー側でも厳格に検証）。
  // 例：title_transfer → completed（＝売主への送金確定）は買主のみ実行可。
  // 入金前（initiated）はここからは進められない。決済か、運営の入金確認だけが保全に進める。
  const callerRole: 'buyer' | 'seller' = tx.buyer_id === user.id ? 'buyer' : 'seller';
  const na = ESCROW_NEXT_ACTION[tx.status as EscrowStatus];
  if (tx.status === 'initiated' || tx.status !== expected || !na || (na.by !== 'both' && na.by !== callerRole)) {
    redirect(`/escrow/${escrowId}`);
  }

  const idx = ORDER.indexOf(tx.status as EscrowStatus);
  if (idx < 0 || idx >= ORDER.length - 1) return;
  const next = ORDER[idx + 1];

  // 競合防止：現在ステータスのときだけ遷移（二重送信・同時操作対策）。
  const { data: moved, error: upErr } = await svc
    .from('escrow_transactions')
    .update({ status: next })
    .eq('id', escrowId)
    .eq('status', tx.status)
    .select('id')
    .maybeSingle();
  if (upErr || !moved) redirect(`/escrow/${escrowId}`);

  if (next !== 'completed') {
    const other = callerRole === 'buyer' ? tx.seller_id : tx.buyer_id;
    after(() => createNotification(other, 'escrow', '取引が次の段階に進みました', next === 'inspection' ? '現車確認が完了しました。名義変更のお手続きに進みます。' : '名義変更のお手続きが始まりました。', `/escrow/${escrowId}`).catch(() => {}));
  }
  if (next === 'completed') {
    const { error: soldErr } = await svc.from('listings').update({ status: 'sold' }).eq('id', tx.listing_id);
    if (soldErr) console.error('[escrow] 出品を売約済みにできませんでした:', soldErr.message);

    // 加盟店の自社在庫が売れた場合は成果報酬（販売手数料）を記録
    await recordDealerSaleCommission(escrowId);

    // Dispatch webhook if listing belongs to a dealer
    const { data: listing } = await svc
      .from('listings')
      .select('dealer_id, title, price')
      .eq('id', tx.listing_id)
      .maybeSingle();
    if (listing?.dealer_id) {
      after(() => dispatchWebhook(listing.dealer_id, 'deal.completed', {
        escrow_id: escrowId,
        listing_id: tx.listing_id,
        title: listing.title,
        amount: tx.amount,
        buyer_id: tx.buyer_id,
        seller_id: tx.seller_id,
      }).then(() => {}, () => {}));
    }

    // 取引完了メール + 通知（応答のあとに送る。失敗しても取引の結果に影響しない）
    const listingTitle = listing?.title ?? '';
    after(async () => {
      try {
        const [buyerRes, sellerRes] = await Promise.all([
          svc.auth.admin.getUserById(tx.buyer_id),
          svc.auth.admin.getUserById(tx.seller_id),
        ]);
        const buyerEmail = buyerRes.data?.user?.email;
        const sellerEmail = sellerRes.data?.user?.email;
        if (buyerEmail) {
          await sendDealCompletedEmail(buyerEmail, { listingTitle: escapeHtml(listingTitle), amount: tx.amount, escrowId, role: 'buyer' });
        }
        if (sellerEmail) {
          await sendDealCompletedEmail(sellerEmail, { listingTitle: escapeHtml(listingTitle), amount: tx.amount, escrowId, role: 'seller' });
        }
        // 買主・売主両方への取引完了通知
        await Promise.all([
          createNotification(
            tx.buyer_id,
            'escrow',
            '取引が完了しました',
            `「${listingTitle}」の取引が完了しました。`,
            `/escrow/${escrowId}`
          ),
          createNotification(
            tx.seller_id,
            'escrow',
            '取引が完了しました',
            `「${listingTitle}」の取引が完了しました。`,
            `/escrow/${escrowId}`
          ),
        ]);
      } catch { /* メール・通知送信失敗は無視 */ }
    });
  }
  revalidatePath(`/escrow/${escrowId}`);
}

/** 名義変更オプションを変更（お支払い前・買主のみ）。 */
export async function setTitleOption(escrowId: string, option: TitleTransferOption) {
  const e = await editableTx(escrowId);
  // エスクローでは名義変更代行は必須。当事者間の自己手続き（self）は不可。代行のみ許可。
  if (e.error !== null || option === 'self') redirect(`/escrow/${escrowId}`);

  // 軽自動車は区分が1つ（封印なし）。普通車は remote（遠隔）／standard（近隣・封印不要）。
  const [{ data: l }, { data: b }] = await Promise.all([
    e.svc.from('listings').select('body_type, prefecture').eq('id', e.tx.listing_id).maybeSingle(),
    e.svc.from('profiles').select('prefecture').eq('id', e.tx.buyer_id).maybeSingle(),
  ]);
  const listing = l as { body_type?: string | null; prefecture?: string | null } | null;
  const far = judgeTitleTransfer((b as { prefecture?: string | null } | null)?.prefecture, listing?.prefecture).distance === 'far';
  const svcKind: TitleService = isKeiBody(listing?.body_type) ? 'kei' : option === 'remote' || far ? 'remote' : 'standard';
  const cfg = await getPricingConfig();

  await e.svc
    .from('escrow_transactions')
    .update({ title_option: titleOptionOf(svcKind), title_fee: titleServiceFee(svcKind, cfg) })
    .eq('id', escrowId)
    .eq('status', 'initiated');
  await recalcEscrow(e.svc, escrowId);
  revalidatePath(`/escrow/${escrowId}`);
}

/** 追加オプション（保証・車庫証明）を取引に保存（お支払い前・買主のみ）。
 *  金額はサーバー側の料金表と照らし合わせ、一致しないものは保存しない。 */
export async function setEscrowOptions(
  escrowId: string,
  options: { key: string; label: string; amount: number }[],
): Promise<Result> {
  const e = await editableTx(escrowId);
  if (e.error !== null) return { error: e.error };

  const cfg = await getPricingConfig();
  const list = Array.isArray(options) ? options : [];
  const clean: { key: string; label: string; amount: number }[] = [];

  if (cfg.garageProofFee > 0 && list.some((o) => o?.key === 'garage')) {
    clean.push({ key: 'garage', label: '車庫証明代行', amount: cfg.garageProofFee });
  }
  const w = list.find((o) => o?.key === 'warranty');
  if (w) {
    const { data: l } = await e.svc.from('listings').select('year, mileage_km, maker, body_type').eq('id', e.tx.listing_id).maybeSingle();
    const v = l as { year?: number | null; mileage_km?: number | null; maker?: string | null; body_type?: string | null } | null;
    const fees = warrantyFeesFor({ year: v?.year, mileageKm: v?.mileage_km, maker: v?.maker, bodyType: v?.body_type }, cfg.warrantyAdjustPercent);
    const amount = Math.round(Number(w.amount) || 0);
    if (!fees.has(amount)) return { error: '保証の料金を確認できませんでした。画面を更新して、もう一度お選びください。' };
    clean.push({ key: 'warranty', label: String(w.label || '故障保証').slice(0, 60), amount });
  }

  const { data: saved, error } = await e.svc
    .from('escrow_transactions')
    .update({ options: clean, options_total: clean.reduce((s, o) => s + o.amount, 0) })
    .eq('id', escrowId)
    .eq('status', 'initiated')
    .select('id')
    .maybeSingle();
  if (error || !saved) return { error: 'オプションの保存に失敗しました。もう一度お試しください。' };
  const r = await recalcEscrow(e.svc, escrowId);
  revalidatePath(`/escrow/${escrowId}`);
  return r;
}

/** 支払い方法を選択（お支払い前のみ）。カード手数料・ローン手数料を計算し直す。 */
export async function setPaymentMethod(escrowId: string, method: PaymentMethod): Promise<Result> {
  if (!['cash', 'loan', 'credit'].includes(method)) return { error: '支払い方法を選び直してください' };
  const e = await editableTx(escrowId);
  if (e.error !== null) return { error: e.error };
  if (method === 'credit' && !isCardAllowed(escrowSubtotal(e.tx))) return { error: CARD_LIMIT_ERROR };

  const { error } = await e.svc
    .from('escrow_transactions')
    // 2回払いはカード専用。ほかの方法を選んだら1回払いに戻す
    .update({ payment_method: method, ...(method === 'credit' ? {} : { installment_count: 1 }) })
    .eq('id', escrowId)
    .eq('status', 'initiated');
  if (error) return { error: '支払い方法を保存できませんでした。もう一度お試しください。' };
  const r = await recalcEscrow(e.svc, escrowId);
  revalidatePath(`/escrow/${escrowId}`);
  return r;
}

const CARD_LIMIT_ERROR = `${(CARD_MAX_YEN / 10000).toLocaleString()}万円を超えるお取引はカード決済をご利用いただけません。銀行振込でのお支払いをお選びください。`;

/**
 * クレジットカードの支払い回数を設定（お支払い前・買主のみ）。
 * 2回を選ぶと定額の分割手数料（INSTALLMENT_FEE）を上乗せする。
 * ※ カード決済へのサーチャージはカードブランド/Square規約で制限される場合があるため、
 *    本番で有効化する前に可否を確認すること。
 */
export async function setInstallment(escrowId: string, count: 1 | 2) {
  const e = await editableTx(escrowId);
  if (e.error !== null || (count !== 1 && count !== 2)) redirect(`/escrow/${escrowId}`);
  if (count === 2 && !isCardAllowed(escrowSubtotal(e.tx))) redirect(`/escrow/${escrowId}`);

  await e.svc
    .from('escrow_transactions')
    .update({ installment_count: count, ...(count === 2 ? { payment_method: 'credit' } : {}) })
    .eq('id', escrowId)
    .eq('status', 'initiated');
  await recalcEscrow(e.svc, escrowId);
  revalidatePath(`/escrow/${escrowId}`);
}

/** クーポンを適用する（お支払い前・買主のみ）。割引額はサーバー側で計算する。 */
export async function applyEscrowCoupon(escrowId: string, code: string): Promise<Result> {
  const e = await editableTx(escrowId);
  if (e.error !== null) return { error: e.error };
  if (!code?.trim()) return { error: 'クーポンコードを入力してください' };
  const r = await applyCoupon(e.svc, { id: escrowId, buyer_id: e.tx.buyer_id }, code);
  revalidatePath(`/escrow/${escrowId}`);
  return r;
}

/** 適用したクーポンを外す（お支払い前・買主のみ）。 */
export async function removeEscrowCoupon(escrowId: string): Promise<Result> {
  const e = await editableTx(escrowId);
  if (e.error !== null) return { error: e.error };
  await releaseCoupon(e.svc, escrowId);
  const r = await recalcEscrow(e.svc, escrowId);
  revalidatePath(`/escrow/${escrowId}`);
  return r;
}

/**
 * お支払い（買主・入金前のみ）。
 * カードは Square で決済し、成功したら保全（funds_held）に進む。
 * 銀行振込・ローンは申告を記録し、運営が入金を確認してから保全に進む。
 */
export async function confirmEscrowPayment(escrowId: string, sourceId?: string): Promise<Result> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: '未ログインです' };

  const svc = createServiceClient();
  const load = () => svc.from('escrow_transactions').select('*').eq('id', escrowId).maybeSingle();
  let { data: tx } = await load();
  if (!tx || tx.buyer_id !== user.id) return { error: '権限がありません' };
  if (tx.status !== 'initiated') return { error: 'この取引はすでに入金済みです' };
  if (tx.transfer_reported_at) return { error: 'お支払いの申告を受け付けています。運営の確認をお待ちください。' };

  // 購入前の重要事項同意（書面確認）が記録されているか。未同意・確認できないときは進めない。
  const { data: consent, error: consentErr } = await svc
    .from('escrow_events').select('id').eq('escrow_id', escrowId).eq('type', 'buyer_consent').limit(1).maybeSingle();
  if (consentErr) return { error: '同意の記録を確認できませんでした。時間をおいてお試しください。' };
  if (!consent) return { error: '購入前の重要事項への同意が必要です。取引ページでご確認のうえお進みください。' };

  const block = await dealKycBlock(svc, { buyerId: tx.buyer_id, sellerId: tx.seller_id, listingId: tx.listing_id, viewerId: user.id });
  if (block) return { error: block.message };

  // 2回払いは Square の決済ページ（リダイレクト）専用。この画面の一括払いとは併用しない。
  if (tx.installment_count === 2) {
    return { error: '2回に分けてのお支払いは「Squareの決済ページで支払う」からお手続きください。' };
  }
  const method = tx.payment_method as PaymentMethod | null;
  if (!method) return { error: '支払い方法を選択してください' };
  if (method === 'credit' && !isCardAllowed(escrowSubtotal(tx))) return { error: CARD_LIMIT_ERROR };

  // 古い金額のまま請求しないよう、支払う直前に計算し直す
  const before = escrowBuyerTotal(tx);
  const re = await recalcEscrow(svc, escrowId);
  if (re.error) return { error: re.error };
  ({ data: tx } = await load());
  if (!tx) return { error: '取引が見つかりません' };
  const total = escrowBuyerTotal(tx);
  if (total !== before) {
    revalidatePath(`/escrow/${escrowId}`);
    return { error: 'お支払い金額が更新されました。内訳をご確認のうえ、もう一度お進みください。' };
  }
  // 売買契約書（電子契約）が完了しているか
  const contract = await escrowContractGate(escrowId, svc);
  if (contract.active && !contract.ok) return { error: contract.message };

  if (method !== 'credit') {
    const { data: reported, error } = await svc
      .from('escrow_transactions')
      .update({ transfer_reported_at: new Date().toISOString() })
      .eq('id', escrowId).eq('status', 'initiated').is('transfer_reported_at', null)
      .select('id').maybeSingle();
    if (error) return { error: '申告を保存できませんでした。もう一度お試しください。' };
    if (reported) {
      const label = method === 'loan' ? 'ローンの利用' : '銀行振込';
      after(() => alertOps(`${label}の入金確認をお願いします`, [
        `買主が${label}を申告しました。${method === 'loan' ? 'ローン会社からの入金' : '着金'}を確認し、管理画面「取引監視」で入金を確認してください。`,
        `取引ID：${escrowId}`, `金額：${total.toLocaleString()}円`,
      ], '/admin/escrow'));
    }
    revalidatePath(`/escrow/${escrowId}`);
    revalidatePath('/admin/escrow');
    return { error: null };
  }

  // ── カード決済 ──
  let paymentId: string | null = null;
  if (isSquareConfigured()) {
    if (!sourceId) return { error: 'カード情報が確認できませんでした' };
    // 二度押しで2回決済しないよう、先に「処理中」の印を付けられた1回だけが決済に進む
    if (isPendingPayment(tx.square_payment_id)) return { error: 'お支払いの処理中です。少し待ってから画面を更新してください。' };
    const mark = `${PENDING_PREFIX}${Date.now()}`;
    let claim = svc.from('escrow_transactions').update({ square_payment_id: mark }).eq('id', escrowId).eq('status', 'initiated').eq('installment_1_paid', false);
    claim = tx.square_payment_id ? claim.eq('square_payment_id', tx.square_payment_id) : claim.is('square_payment_id', null);
    const { data: claimed } = await claim.select('id').maybeSingle();
    if (!claimed) return { error: 'お支払いの処理中です。少し待ってから画面を更新してください。' };

    const result = await createSquarePayment({
      sourceId,
      amountYen: total,
      idempotencyKey: squareKey('pay', escrowId, sourceId),
      note: escrowNote(escrowId),
    });
    if (!result.ok) {
      await svc.from('escrow_transactions').update({ square_payment_id: tx.square_payment_id }).eq('id', escrowId).eq('square_payment_id', mark);
      return { error: `決済に失敗しました：${result.error ?? ''}` };
    }
    paymentId = result.paymentId ?? null;
  } else if (process.env.NODE_ENV === 'production') {
    // 本番で決済未設定なら無課金確定を拒否（デモ合格の無効化）
    return { error: '決済サービスが未設定のため、現在お支払いを受け付けられません。運営までお問い合わせください。' };
  }

  const { data: held, error } = await svc
    .from('escrow_transactions')
    .update({ status: 'funds_held', square_payment_id: paymentId, installment_1_paid: true })
    .eq('id', escrowId).eq('status', 'initiated').select('id').maybeSingle();
  if (held) {
    after(() => notifyPaymentHeld(escrowId));
  } else {
    // 決済は済んでいる。Webhook が先に確定していれば問題なし。それ以外は運営が確認する
    const { data: now } = await load();
    if (error || now?.status !== 'funds_held') {
      after(() => alertOps('カード決済は成功しましたが、取引に反映できていません', [`取引ID：${escrowId}`, `Square 決済番号：${paymentId ?? '不明'}`], '/admin/escrow'));
      return { error: 'お支払いは完了しましたが、画面への反映に時間がかかっています。もう一度お支払いにならず、運営からの連絡をお待ちください。' };
    }
  }
  revalidatePath(`/escrow/${escrowId}`);
  return { error: null };
}

/** 完了取引について取引相手を評価。RLS で完了済み・当事者のみ許可。 */
export async function submitReview(
  escrowId: string,
  revieweeId: string,
  rating: number,
  comment: string
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: '未ログインです' };
  if (rating < 1 || rating > 5) return { error: '評価は1〜5で入力してください' };

  const { error } = await supabase.from('reviews').insert({
    escrow_id: escrowId,
    reviewer_id: user.id,
    reviewee_id: revieweeId,
    rating,
    comment: maskContacts(comment.trim()) || null,
  });
  if (error) return { error: error.message };

  // 口コミ投稿のお礼：個人宛¥5,000クーポンを発行（取引×投稿者ごとに1枚・冪等）。
  // クーポン発行や通知の失敗はレビュー投稿自体の成功を妨げない。
  let coupon: string | null = null;
  try {
    const svc = createServiceClient();
    const res = await grantPersonalCoupon(svc, 'review', [escrowId, user.id]);
    coupon = res.code;
    if (res.created && res.code) {
      await createNotification(
        user.id,
        'system',
        '🎁 口コミ投稿ありがとうございます',
        `お礼として次回のお取引で使える¥${res.value.toLocaleString()}クーポンをプレゼント！ クーポンコード：${res.code}（180日間有効・1回限り）`,
        '/dashboard',
      );
    }
  } catch {
    /* クーポン発行失敗は無視 */
  }

  revalidatePath(`/escrow/${escrowId}`);
  return { error: null, coupon };
}

/** 取引をキャンセル（入金前／保全中のみ）。出品は公開中に戻し、カードの入金は返金する。 */
export async function cancelEscrow(escrowId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const svc = createServiceClient();
  const { data: tx } = await svc.from('escrow_transactions').select('buyer_id, seller_id').eq('id', escrowId).maybeSingle();
  if (!tx || (tx.buyer_id !== user.id && tx.seller_id !== user.id)) redirect('/messages');

  const r = await cancelEscrowTx(svc, escrowId, { from: ['initiated', 'funds_held'], actorId: user.id });
  if (!r.error) await cancelEscrowContract(escrowId, tx.buyer_id === user.id ? '買主' : '売主', svc).catch((e) => console.error('[contracts] 契約書の取消に失敗:', e instanceof Error ? e.message : e));
  if (r.error) console.warn(`[escrow] キャンセルできず escrow=${escrowId}: ${r.error}`);
  revalidatePath(`/escrow/${escrowId}`);
}
