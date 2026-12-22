'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { createNotification } from '@/lib/notifications';
import { approveViewingLocation, revealViewingLocation, revokeViewingLocation } from '@/lib/viewing-location-server';
import type { RevealedLocation } from '@/lib/viewing-location';

const LOGIN = 'ログインの有効期限が切れています。もう一度ログインしてください。';
async function currentUserId(): Promise<string | null> {
  const { data: { user } } = await (await createClient()).auth.getUser();
  return user?.id ?? null;
}

/** 売り手：確定した予定について、正確な場所の表示を承認する。 */
export async function approveLocation(appointmentId: string, formData: FormData): Promise<{ error: string | null }> {
  const uid = await currentUserId();
  if (!uid) return { error: LOGIN };
  const v = (k: string) => String(formData.get(k) ?? '');
  const r = await approveViewingLocation(createServiceClient(), uid, appointmentId, {
    address: v('address'), lat: v('lat'), lng: v('lng'), note: v('note'), hours: v('hours'),
  });
  if (!r.ok) return { error: r.error };
  // お知らせに住所は載せない
  await createNotification(r.appt.buyer_id, 'message', '現車確認の場所が見られるようになりました', '売り手が場所の表示を承認しました。チャットの画面からご確認ください。', `/messages/${r.appt.conversation_id}`);
  revalidatePath(`/messages/${r.appt.conversation_id}`);
  return { error: null };
}

/** 売り手：場所の表示を取り消す。 */
export async function revokeLocation(appointmentId: string): Promise<{ error: string | null }> {
  const uid = await currentUserId();
  if (!uid) return { error: LOGIN };
  const r = await revokeViewingLocation(createServiceClient(), uid, appointmentId);
  if (!r.ok) return { error: r.error };
  await createNotification(r.appt.buyer_id, 'message', '現車確認の場所の表示が取り消されました', '売り手が場所の表示を取り消しました。訪問の前に、チャットで売り手にご確認ください。', `/messages/${r.appt.conversation_id}`);
  revalidatePath(`/messages/${r.appt.conversation_id}`);
  return { error: null };
}

/** 買い手：正確な場所を見る（見た日時が記録され、売り手に表示される）。 */
export async function revealLocation(locationId: string): Promise<{ error: string | null; location?: RevealedLocation }> {
  const uid = await currentUserId();
  if (!uid) return { error: LOGIN };
  const r = await revealViewingLocation(createServiceClient(), uid, locationId);
  return r.ok ? { error: null, location: r.location } : { error: r.error };
}
