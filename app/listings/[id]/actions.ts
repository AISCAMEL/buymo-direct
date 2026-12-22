'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import type { ListingStatus } from '@/lib/types';
import { openConversation, contactResumePath } from '@/lib/conversation-start';
import { ownVideoPath } from '@/lib/listing-video';

/**
 * 出品詳細から売主に問い合わせる：会話を作成（または既存を取得）してスレッドへ遷移。
 * 未ログインなら、ログイン後にそのまま会話へ進めるよう /listings/<id>/contact を戻り先にする。
 */
export async function startConversation(formData: FormData) {
  const listingId = String(formData.get('listing_id'));
  const intent = String(formData.get('intent') ?? '');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent(contactResumePath(listingId, intent))}`);
  redirect(await openConversation(supabase, user.id, listingId, intent));
}

/** 出品ステータスを変更（売主のみ）。取り下げ=closed / 再出品=active。 */
export async function setListingStatus(listingId: string, status: ListingStatus): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/listings/${listingId}`);

  // 出品者が変えられるのは「公開中 ⇔ 取り下げ」だけ。商談中・売却済み・本部確認中の車は動かせない（二重売りの防止）
  if (status !== 'active' && status !== 'closed') return { error: 'この変更はできません。' };
  if (status === 'active') {
    const { data: l } = await supabase.from('listings').select('dealer_id').eq('id', listingId).eq('seller_id', user.id).maybeSingle();
    if (l?.dealer_id) {
      const { data: d } = await supabase.from('dealers').select('status').eq('id', l.dealer_id).maybeSingle();
      if (d?.status !== 'approved') return { error: '加盟店の審査中・停止中のため、再出品できません。くわしくは本部へお問い合わせください。' };
    }
  }

  // RLS（listings_update_own）により他人の出品は更新できない
  const { data, error } = await supabase
    .from('listings')
    .update({ status })
    .eq('id', listingId)
    .eq('seller_id', user.id)
    .eq('status', status === 'active' ? 'closed' : 'active')
    .select('id');
  if (error || !data?.length) {
    if (error) console.error('[listings] 状態の変更に失敗:', error.message);
    return { error: '変更できませんでした。時間をおいてもう一度お試しください。' };
  }

  revalidatePath(`/listings/${listingId}`);
  revalidatePath('/dashboard/listings');
  return { error: null };
}

/**
 * 出品を削除（売主のみ）。Storage上の画像もベストエフォートで削除。
 * 取引（escrow_transactions）は出品と一緒に消える設定のため、キャンセル以外の取引があれば削除を断る。
 */
export async function deleteListing(listingId: string): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/listings/${listingId}`);

  const { data: listing } = await supabase
    .from('listings')
    .select('id, seller_id, video_url')
    .eq('id', listingId)
    .maybeSingle();
  if (!listing || listing.seller_id !== user.id) redirect('/dashboard/listings');

  // 確認できないときは消さない（取引の記録を失わないため）
  try {
    const { count, error } = await createServiceClient()
      .from('escrow_transactions')
      .select('id', { count: 'exact', head: true })
      .eq('listing_id', listingId)
      .neq('status', 'cancelled');
    if (error || count == null) throw new Error(error?.message ?? '件数を取得できませんでした');
    if (count > 0) {
      return { error: '進行中または完了した取引があるため、この出品は削除できません。取引の記録を残す必要があります。' };
    }
  } catch (e) {
    console.error('[listings] 取引の確認に失敗:', e instanceof Error ? e.message : e);
    return { error: '取引の有無を確認できなかったため、削除しませんでした。時間をおいてもう一度お試しください。' };
  }

  // Storage の画像オブジェクトを公開URLからパスを復元（出品を消すと listing_images も消えるので先に読む）
  const { data: images } = await supabase
    .from('listing_images')
    .select('url')
    .eq('listing_id', listingId);
  const marker = '/listing-images/';
  const paths = (images ?? [])
    .map((img: { url: string }) => {
      const i = img.url.indexOf(marker);
      return i >= 0 ? img.url.slice(i + marker.length) : null;
    })
    .filter((p): p is string => !!p);
  // アップロードした出品動画（本人のフォルダ/videos/）も消す
  const videoPath = ownVideoPath((listing as { video_url?: string | null }).video_url, user.id);
  if (videoPath) paths.push(videoPath);

  // listing_images / conversations は FK の on delete cascade で消える
  const { data: deleted, error: delErr } = await supabase
    .from('listings').delete().eq('id', listingId).eq('seller_id', user.id).select('id');
  if (delErr || !deleted?.length) {
    if (delErr) console.error('[listings] 削除に失敗:', delErr.message);
    return { error: '削除できませんでした。陸送や保証などの記録が残っている場合は削除できません。「取り下げ」をご利用ください。' };
  }

  // 出品が消えてから画像を消す（削除に失敗したのに写真だけ消えるのを防ぐ）
  if (paths.length > 0) {
    await supabase.storage.from('listing-images').remove(paths);
  }

  revalidatePath('/dashboard/listings');
  redirect('/dashboard/listings');
}
