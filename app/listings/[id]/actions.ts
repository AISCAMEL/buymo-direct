'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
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
export async function setListingStatus(listingId: string, status: ListingStatus) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/listings/${listingId}`);

  // RLS（listings_update_own）により他人の出品は更新できない
  await supabase
    .from('listings')
    .update({ status })
    .eq('id', listingId)
    .eq('seller_id', user.id);

  revalidatePath(`/listings/${listingId}`);
  revalidatePath('/dashboard/listings');
}

/** 出品を削除（売主のみ）。Storage上の画像もベストエフォートで削除。 */
export async function deleteListing(listingId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/listings/${listingId}`);

  const { data: listing } = await supabase
    .from('listings')
    .select('id, seller_id')
    .eq('id', listingId)
    .maybeSingle();
  if (!listing || listing.seller_id !== user.id) redirect('/dashboard/listings');

  // Storage の画像オブジェクトを公開URLからパスを復元して削除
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
  const { data: vrow } = await supabase.from('listings').select('video_url').eq('id', listingId).maybeSingle();
  const videoPath = ownVideoPath((vrow as { video_url?: string | null } | null)?.video_url, user.id);
  if (videoPath) paths.push(videoPath);
  if (paths.length > 0) {
    await supabase.storage.from('listing-images').remove(paths);
  }

  // listing_images / conversations / escrow は FK の on delete cascade で消える
  await supabase.from('listings').delete().eq('id', listingId).eq('seller_id', user.id);

  revalidatePath('/dashboard/listings');
  redirect('/dashboard/listings');
}
