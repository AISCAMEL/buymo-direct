// エスクロー取引の共通処理（サーバー専用・サービスロール）。
// 呼び出し側で「誰がこの操作をしてよいか」を確かめてから使う。
import { createServiceClient } from '@/lib/supabase/service';
import { escrowFee, sellerSideEscrowFee } from '@/lib/fees';
import { getPricingConfig } from '@/lib/settings';
import { judgeTitleTransfer } from '@/lib/title-region';
import { defaultTitleService, isKeiBody, titleOptionOf, titleServiceFee } from '@/lib/title-service';
import { createNotification } from '@/lib/notifications';
import { sendEscrowCreatedEmail, sendPaymentConfirmedEmail } from '@/lib/email';
import { refundByStoredIds, isSquareConfigured } from '@/lib/square';
import { alertOps, escapeHtml } from '@/lib/ops-alert';
import { kycStatusOf, sellerVerified } from '@/lib/kyc-gate';
import { couponDiscountFor, escrowBuyerTotal, escrowMethodFees, escrowSubtotal, type CouponRule } from '@/lib/escrow-total';
import type { EscrowStatus } from '@/lib/types';

type DB = ReturnType<typeof createServiceClient>;

export const ESCROW_LIVE: EscrowStatus[] = ['initiated', 'funds_held', 'inspection', 'title_transfer', 'disputed'];
/** カード決済の処理中を表す仮の番号（二重決済の防止）。 */
export const PENDING_PREFIX = 'pending:';
const PENDING_TTL_MS = 3 * 60 * 1000;

export function isPendingPayment(id: string | null | undefined, now = Date.now()): boolean {
  if (!id?.startsWith(PENDING_PREFIX)) return false;
  return now - Number(id.slice(PENDING_PREFIX.length)) < PENDING_TTL_MS;
}
/** Square に問い合わせられる番号か（仮の番号・デモを除く）。 */
export function isRealPaymentId(id: string | null | undefined): id is string {
  return !!id && !id.startsWith(PENDING_PREFIX) && !id.startsWith('demo-');
}

async function listingTitle(svc: DB, listingId: string): Promise<string> {
  const { data } = await svc.from('listings').select('title').eq('id', listingId).maybeSingle();
  return (data as { title?: string } | null)?.title ?? '車両';
}

/** 商談中の出品を公開中に戻す（ほかに進行中の取引がないときだけ）。 */
export async function releaseListing(svc: DB, listingId: string): Promise<void> {
  const { data: live } = await svc
    .from('escrow_transactions').select('id').eq('listing_id', listingId).in('status', ESCROW_LIVE).limit(1);
  if (live?.length) return;
  const { error } = await svc.from('listings').update({ status: 'active' }).eq('id', listingId).eq('status', 'reserved');
  if (error) console.error('[escrow] 出品を公開中に戻せませんでした:', error.message);
}

/**
 * 取引を開始する。出品を先に「商談中」にできた人だけが取引を作れる（二重売りの防止）。
 * 同じ買主の進行中の取引があれば、それを返す。
 */
export async function startEscrow(svc: DB, p: {
  listingId: string; conversationId: string; buyerId: string; sellerId: string;
  /** 合意額。省略時は出品価格。 */
  amount?: number;
}): Promise<{ escrowId: string; created: boolean } | { error: string }> {
  const { data: liveRows, error: liveErr } = await svc
    .from('escrow_transactions').select('id, buyer_id').eq('listing_id', p.listingId).in('status', ESCROW_LIVE).order('created_at', { ascending: false });
  if (liveErr) return { error: '取引の確認に失敗しました。時間をおいてお試しください。' };
  const live = (liveRows ?? []) as { id: string; buyer_id: string }[];
  const mine = live.find((t) => t.buyer_id === p.buyerId);
  if (mine) return { escrowId: mine.id, created: false };
  if (live.length) return { error: 'この車は、ほかの方と商談中です。' };

  const { data: claimed, error: claimErr } = await svc
    .from('listings').update({ status: 'reserved' }).eq('id', p.listingId).eq('seller_id', p.sellerId).eq('status', 'active')
    .select('price, prefecture, dealer_id, body_type').maybeSingle();
  if (claimErr) return { error: '取引の開始に失敗しました。時間をおいてお試しください。' };
  if (!claimed) return { error: 'この車は現在お申し込みを受け付けていません。' };
  const listing = claimed as { price: number | null; prefecture: string | null; dealer_id: string | null; body_type: string | null };

  try {
    const amount = p.amount ?? listing.price ?? 0;
    if (amount <= 0) throw new Error('金額が設定されていません');
    const cfg = await getPricingConfig();
    // 名義変更代行は必須（買い手負担）。普通車は買主の登録地域 × 車両の所在地で近隣か遠方かを決め、判定不能は遠方前提。
    const { data: buyer } = await svc.from('profiles').select('prefecture').eq('id', p.buyerId).maybeSingle();
    const judged = judgeTitleTransfer((buyer as { prefecture?: string | null } | null)?.prefecture, listing.prefecture);
    const title = defaultTitleService(isKeiBody(listing.body_type), judged.distance);
    const { data: created, error } = await svc
      .from('escrow_transactions')
      .insert({
        listing_id: p.listingId,
        conversation_id: p.conversationId,
        buyer_id: p.buyerId,
        seller_id: p.sellerId,
        amount,
        // 手数料は作成時の金額を取引に記録し、あとから計算し直さない
        escrow_fee: escrowFee(amount, cfg, true),
        seller_fee: sellerSideEscrowFee(amount, cfg, !!listing.dealer_id),
        title_option: titleOptionOf(title),
        title_fee: titleServiceFee(title, cfg),
        status: 'initiated',
      })
      .select('id').single();
    if (error || !created) throw new Error(error?.message ?? 'insert failed');
    return { escrowId: created.id as string, created: true };
  } catch (e) {
    console.error('[escrow] 取引の作成に失敗:', e instanceof Error ? e.message : e);
    await releaseListing(svc, p.listingId);
    return { error: '取引の作成に失敗しました。時間をおいてお試しください。' };
  }
}

/** 取引開始のお知らせ（操作した本人以外へ通知、買主へメール）。 */
export async function notifyEscrowStarted(escrowId: string, actorId: string): Promise<void> {
  try {
    const svc = createServiceClient();
    const { data } = await svc.from('escrow_transactions').select('buyer_id, seller_id, listing_id, amount').eq('id', escrowId).maybeSingle();
    const tx = data as { buyer_id: string; seller_id: string; listing_id: string; amount: number } | null;
    if (!tx) return;
    const title = await listingTitle(svc, tx.listing_id);
    const other = actorId === tx.buyer_id ? tx.seller_id : tx.buyer_id;
    const otherOk = other === tx.seller_id ? (await sellerVerified(svc, other, tx.listing_id)).ok : (await kycStatusOf(svc, other)) === 'verified';
    await createNotification(other, 'escrow', '取引が始まりました',
      `「${title}」のエスクロー取引が始まりました。${otherOk ? '' : 'お支払いに進むには、あなたの本人確認が必要です。マイページの「本人確認」から書類をご提出ください。'}`,
      `/escrow/${escrowId}`);
    const { data: u } = await svc.auth.admin.getUserById(tx.buyer_id);
    if (u?.user?.email) await sendEscrowCreatedEmail(u.user.email, { listingTitle: escapeHtml(title), amount: tx.amount, escrowId });
  } catch (e) {
    console.error('[escrow] 開始のお知らせに失敗:', e instanceof Error ? e.message : e);
  }
}

/** 入金・保全の完了を買主・売主へ知らせる（カード・振込・ローン共通）。 */
export async function notifyPaymentHeld(escrowId: string): Promise<void> {
  try {
    const svc = createServiceClient();
    const { data } = await svc.from('escrow_transactions').select('*').eq('id', escrowId).maybeSingle();
    if (!data) return;
    const tx = data as { buyer_id: string; seller_id: string; listing_id: string; amount: number };
    const title = await listingTitle(svc, tx.listing_id);
    await Promise.all([
      createNotification(tx.seller_id, 'escrow', '入金を確認しました', `「${title}」の入金が確認されました。取引を進めてください。`, `/escrow/${escrowId}`),
      createNotification(tx.buyer_id, 'escrow', '入金が確認されました', `「${title}」のご入金を確認しました。現車確認・お引渡しへ進みます。`, `/escrow/${escrowId}`),
    ]);
    const [buyer, seller] = await Promise.all([svc.auth.admin.getUserById(tx.buyer_id), svc.auth.admin.getUserById(tx.seller_id)]);
    const be = buyer.data?.user?.email;
    const se = seller.data?.user?.email;
    // 買主には実際のお支払い額、売主には車両代金を案内する
    if (be) await sendPaymentConfirmedEmail(be, { listingTitle: escapeHtml(title), amount: escrowBuyerTotal(data), escrowId, role: 'buyer' });
    if (se) await sendPaymentConfirmedEmail(se, { listingTitle: escapeHtml(title), amount: tx.amount, escrowId, role: 'seller' });
  } catch (e) {
    console.error('[escrow] 入金のお知らせに失敗:', e instanceof Error ? e.message : e);
  }
}

/** 入金前の取引の、カード手数料・ローン手数料・クーポン割引を今の内容で計算し直す。 */
export async function recalcEscrow(svc: DB, escrowId: string): Promise<{ error: string | null }> {
  const { data: tx } = await svc.from('escrow_transactions').select('*').eq('id', escrowId).eq('status', 'initiated').maybeSingle();
  if (!tx) return { error: 'この取引は変更できません' };
  const fees = escrowMethodFees(tx, await getPricingConfig());
  const { data: use } = await svc.from('coupon_uses').select('id, coupon_id').eq('escrow_id', escrowId).limit(1).maybeSingle();
  let discount = 0;
  if (use) {
    const { data: c } = await svc.from('coupons').select('type, value, min_amount').eq('id', (use as { coupon_id: string }).coupon_id).maybeSingle();
    discount = couponDiscountFor(c as CouponRule | null, escrowSubtotal(tx));
    if (discount > 0) await svc.from('coupon_uses').update({ discount }).eq('id', (use as { id: string }).id);
  }
  const { error } = await svc.from('escrow_transactions').update({ ...fees, coupon_discount: discount }).eq('id', escrowId).eq('status', 'initiated');
  return { error: error ? '金額の更新に失敗しました。もう一度お試しください。' : null };
}

/** クーポンの使用回数を増減する（同時に使われても数え間違えない）。 */
async function bumpCoupon(svc: DB, couponId: string, delta: 1 | -1): Promise<boolean> {
  for (let i = 0; i < 4; i++) {
    const { data } = await svc.from('coupons').select('used_count, max_uses').eq('id', couponId).maybeSingle();
    const c = data as { used_count: number; max_uses: number | null } | null;
    if (!c) return false;
    if (delta === 1 && c.max_uses != null && c.used_count >= c.max_uses) return false;
    const { data: ok } = await svc.from('coupons').update({ used_count: Math.max(0, c.used_count + delta) })
      .eq('id', couponId).eq('used_count', c.used_count).select('id').maybeSingle();
    if (ok) return true;
  }
  return false;
}

/** 取引にクーポンを適用する。1つの取引につき1枚、1人1回まで。 */
export async function applyCoupon(svc: DB, tx: { id: string; buyer_id: string }, code: string): Promise<{ error: string | null }> {
  const { data } = await svc.from('coupons').select('*').eq('code', code.trim().toUpperCase()).eq('active', true).maybeSingle();
  const c = data as (CouponRule & { id: string; expires_at: string | null }) | null;
  if (!c) return { error: 'このクーポンコードは無効です' };
  if (c.expires_at && new Date(c.expires_at) < new Date()) return { error: 'このクーポンは期限切れです' };
  const { data: row } = await svc.from('escrow_transactions').select('*').eq('id', tx.id).maybeSingle();
  const discount = couponDiscountFor(c, row ? escrowSubtotal(row) : 0);
  if (discount <= 0) return { error: `このクーポンは${(c.min_amount ?? 0).toLocaleString()}円以上の取引が対象です` };
  const { data: used } = await svc.from('coupon_uses').select('id').eq('escrow_id', tx.id).limit(1);
  if (used?.length) return { error: 'この取引にはすでにクーポンが適用されています' };
  const { data: ins, error: insErr } = await svc.from('coupon_uses')
    .insert({ coupon_id: c.id, user_id: tx.buyer_id, escrow_id: tx.id, discount }).select('id').maybeSingle();
  if (insErr || !ins) return { error: 'このクーポンは使用済みです' };
  if (!(await bumpCoupon(svc, c.id, 1))) {
    await svc.from('coupon_uses').delete().eq('id', (ins as { id: string }).id);
    return { error: 'このクーポンは使用済みです' };
  }
  return recalcEscrow(svc, tx.id);
}

/** 取引のクーポンを外して、また使えるように戻す。 */
export async function releaseCoupon(svc: DB, escrowId: string): Promise<void> {
  const { data } = await svc.from('coupon_uses').delete().eq('escrow_id', escrowId).select('coupon_id');
  for (const r of (data ?? []) as { coupon_id: string }[]) await bumpCoupon(svc, r.coupon_id, -1);
}

/**
 * 取引をキャンセルする。支払い済みのカードは返金し、出品を公開中に戻し、相手に知らせる。
 * 自動で返金できないもの（銀行振込・ローン・返金の失敗）は運営へ知らせる。
 */
export async function cancelEscrowTx(
  svc: DB, escrowId: string, opts: { from: EscrowStatus[]; actorId: string; byAdmin?: boolean },
): Promise<{ error: string | null }> {
  const { data: before } = await svc.from('escrow_transactions').select('*').eq('id', escrowId).maybeSingle();
  if (!before) return { error: '取引が見つかりません' };
  if (!opts.from.includes(before.status as EscrowStatus)) return { error: 'この取引は、いまの状態ではキャンセルできません' };
  if (isPendingPayment(before.square_payment_id)) return { error: 'カード決済の処理中です。3分ほど待ってからお試しください。' };
  const { data: tx, error } = await svc.from('escrow_transactions').update({ status: 'cancelled' })
    .eq('id', escrowId).eq('status', before.status).select('*').maybeSingle();
  if (error || !tx) return { error: 'キャンセルできませんでした。画面を更新してお試しください。' };

  const wasPaid = before.status !== 'initiated';
  const notes: string[] = [];
  const ids = [tx.square_payment_id, tx.square_payment_id_2].filter(isRealPaymentId);
  if (ids.length) {
    const cardPaid = wasPaid || tx.installment_1_paid || tx.installment_2_paid;
    if (!isSquareConfigured()) {
      if (cardPaid) notes.push('カードの返金：決済サービスが未設定のため、返金できていません。');
    } else {
      const r = await refundByStoredIds({ storedIds: ids, keyBase: `cancel-${escrowId}`, reason: 'エスクロー取引キャンセルによる返金' });
      if (r.errors.length) notes.push(`カードの返金に失敗したものがあります：${r.errors.join(' / ')}`);
      else if (cardPaid && r.refunded === 0) notes.push('カードの入金記録がありますが、返金する決済が見つかりませんでした。');
    }
  }
  if (tx.payment_method !== 'credit' && (wasPaid || tx.transfer_reported_at)) {
    notes.push('銀行振込またはローンの取引です。入金の有無を確認し、必要なら返金してください。');
  }
  await releaseCoupon(svc, escrowId);
  await releaseListing(svc, tx.listing_id);

  try {
    if (notes.length) await alertOps('キャンセルした取引の返金を確認してください', [`取引ID：${escrowId}`, ...notes], '/admin/escrow');
    const title = await listingTitle(svc, tx.listing_id);
    const targets = [tx.buyer_id, tx.seller_id].filter((id) => opts.byAdmin || id !== opts.actorId);
    await Promise.all(targets.map((id: string) =>
      createNotification(id, 'escrow', '取引がキャンセルされました', `「${title}」の取引がキャンセルされました。`, `/escrow/${escrowId}`)));
  } catch (e) {
    console.error('[escrow] キャンセルのお知らせに失敗:', e instanceof Error ? e.message : e);
  }
  return { error: null };
}
