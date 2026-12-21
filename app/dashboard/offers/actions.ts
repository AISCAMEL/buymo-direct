'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { after } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { notifyEscrowStarted, startEscrow } from '@/lib/escrow-service';
import { dealKycBlock } from '@/lib/kyc-gate';
import { createNotification } from '@/lib/notifications';

type OfferResult = { error: string | null; escrowId?: string; needKyc?: boolean };

async function getAuth() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

/** オファーの相手に結果を知らせる（応答のあとに送る。失敗しても結果に影響しない）。 */
function tell(userId: string, title: string, body: string, link = '/dashboard/offers') {
  after(() => createNotification(userId, 'escrow', title, body, link).catch(() => {}));
}

/**
 * 合意した金額で取引を始める（承認・反対提示の承諾で共通）。
 * オファーを先に「成立」にできた1回だけが進むので、二度押しでも取引は1つしかできない。
 */
async function settleOffer(offerId: string, userId: string, side: 'seller' | 'buyer'): Promise<OfferResult> {
  const svc = createServiceClient();
  const { data: offer } = await svc.from('offers').select('*').eq('id', offerId)
    .eq(side === 'seller' ? 'seller_id' : 'buyer_id', userId).maybeSingle();
  if (!offer) return { error: 'オファーが見つかりません' };
  const from = side === 'seller' ? 'pending' : 'countered';
  if (offer.status !== from) return { error: 'このオファーはすでに対応済みです' };
  if (offer.expires_at && new Date(offer.expires_at) < new Date()) return { error: 'このオファーは期限が切れています' };
  const amount = side === 'seller' ? offer.amount : offer.counter_amount;
  if (!amount || amount <= 0) return { error: '金額が正しくありません' };

  const block = await dealKycBlock(svc, { buyerId: offer.buyer_id, sellerId: offer.seller_id, listingId: offer.listing_id, viewerId: userId });
  if (block?.self) return { error: block.message, needKyc: true };

  const { data: won } = await svc.from('offers').update({ status: 'accepted', updated_at: new Date().toISOString() })
    .eq('id', offerId).eq('status', from).eq('updated_at', offer.updated_at).select('id').maybeSingle();
  if (!won) return { error: 'このオファーは内容が変わったか、すでに対応済みです。画面を更新してください。' };
  const undo = () => svc.from('offers').update({ status: from, updated_at: new Date().toISOString() }).eq('id', offerId).eq('status', 'accepted');

  // 会話を検索または作成（会話を作れるのは買主だけの決まりなので、当事者を確かめたうえでサーバー側で作る）
  const findConv = () => svc.from('conversations').select('id').eq('listing_id', offer.listing_id).eq('buyer_id', offer.buyer_id).limit(1).maybeSingle();
  let conv = (await findConv()).data as { id: string } | null;
  if (!conv) {
    const { data } = await svc.from('conversations')
      .insert({ listing_id: offer.listing_id, buyer_id: offer.buyer_id, seller_id: offer.seller_id }).select('id').maybeSingle();
    conv = (data as { id: string } | null) ?? ((await findConv()).data as { id: string } | null);
  }
  if (!conv) { await undo(); return { error: '会話の作成に失敗しました。もう一度お試しください。' }; }

  const res = await startEscrow(svc, {
    listingId: offer.listing_id, conversationId: conv.id, buyerId: offer.buyer_id, sellerId: offer.seller_id, amount,
  });
  if ('error' in res) { await undo(); return { error: res.error }; }
  if (!res.created) {
    await undo();
    return { error: 'この方とは、すでに同じ車の取引が進行中です。先にその取引をキャンセルすると、新しい金額で始められます。', escrowId: res.escrowId };
  }

  await svc.from('offers').update({ conversation_id: conv.id }).eq('id', offerId);
  await svc.from('messages').insert({
    conversation_id: conv.id,
    sender_id: userId,
    body: `✅ ${side === 'seller' ? 'オファーが成立しました' : '反対提示を承諾しました'}（合意額：¥${Number(amount).toLocaleString()}）。エスクロー取引に進んでください。`,
  });
  after(() => notifyEscrowStarted(res.escrowId, userId));
  revalidatePath('/dashboard/offers');
  revalidatePath(`/escrow/${res.escrowId}`);
  return { error: null, escrowId: res.escrowId };
}

/** 売主がオファーを承認 → 会話を作成しエスクロー開始。 */
export async function sellerAcceptOffer(offerId: string): Promise<OfferResult> {
  const { user } = await getAuth();
  if (!user) return { error: '未ログインです' };
  return settleOffer(offerId, user.id, 'seller');
}

/** 売主がオファーを拒否。 */
export async function sellerRejectOffer(offerId: string): Promise<{ error: string | null }> {
  const { supabase, user } = await getAuth();
  if (!user) return { error: '未ログインです' };

  const { data: row, error } = await supabase
    .from('offers')
    .update({ status: 'rejected', updated_at: new Date().toISOString() })
    .eq('id', offerId)
    .eq('seller_id', user.id)
    .eq('status', 'pending')
    .select('buyer_id')
    .maybeSingle();

  if (error) return { error: '保存に失敗しました。もう一度お試しください。' };
  if (!row) return { error: 'このオファーはすでに対応済みです' };
  tell(row.buyer_id, 'オファーの結果のお知らせ', '売主がオファーを見送りました。');
  revalidatePath('/dashboard/offers');
  return { error: null };
}

/** 売主が反対提示。 */
export async function sellerCounterOffer(
  offerId: string,
  counterAmount: number,
  counterMessage: string
): Promise<{ error: string | null }> {
  const { supabase, user } = await getAuth();
  if (!user) return { error: '未ログインです' };
  if (!Number.isFinite(counterAmount) || counterAmount <= 0) return { error: '反対提示額を入力してください' };

  const { data: row, error } = await supabase
    .from('offers')
    .update({
      status: 'countered',
      counter_amount: Math.round(counterAmount),
      expires_at: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
      counter_message: counterMessage.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', offerId)
    .eq('seller_id', user.id)
    .eq('status', 'pending')
    .select('buyer_id')
    .maybeSingle();

  if (error) return { error: '保存に失敗しました。もう一度お試しください。' };
  if (!row) return { error: 'このオファーはすでに対応済みです' };
  tell(row.buyer_id, '反対提示が届きました', `売主から ¥${Math.round(counterAmount).toLocaleString()} の提示が届きました。内容をご確認ください。`);
  revalidatePath('/dashboard/offers');
  return { error: null };
}

/** 買主が反対提示を承諾 → エスクロー開始。 */
export async function buyerAcceptCounter(offerId: string): Promise<OfferResult> {
  const { user } = await getAuth();
  if (!user) return { error: '未ログインです' };
  return settleOffer(offerId, user.id, 'buyer');
}

/** 買主がオファーまたは反対提示を拒否・キャンセル。 */
export async function buyerCancelOffer(offerId: string): Promise<{ error: string | null }> {
  const { supabase, user } = await getAuth();
  if (!user) return { error: '未ログインです' };

  const { data: row, error } = await supabase
    .from('offers')
    .update({ status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('id', offerId)
    .eq('buyer_id', user.id)
    .in('status', ['pending', 'countered'])
    .select('seller_id')
    .maybeSingle();

  if (error) return { error: '保存に失敗しました。もう一度お試しください。' };
  if (!row) return { error: 'このオファーはすでに対応済みです' };
  tell(row.seller_id, 'オファーが取り下げられました', '買主がオファーを取り下げました。');
  revalidatePath('/dashboard/offers');
  return { error: null };
}
