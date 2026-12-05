// 出品への問い合わせ：会話を作成（または既存を取得）して、行き先のパスを返す。
// フォーム（サーバーアクション）と、ログイン後に戻ってくるURL（/listings/<id>/contact）の両方から使う。

/** 買い手アクション（定型メッセージ）。intent に応じて初回メッセージを自動送信する。 */
export const INTENT_MESSAGES: Record<string, string> = {
  visit: 'この車の現車を見に行きたいです。可能な日程をご相談させてください。',
  testdrive: '試乗は可能でしょうか？ご相談させてください。',
  condition: '車の状態（キズ・修復歴・整備記録など）について詳しく教えてください。',
};

/** ログイン後に問い合わせを続けるURL（ログイン画面の redirect に使う）。 */
export function contactResumePath(listingId: string, intent?: string): string {
  const q = intent && INTENT_MESSAGES[intent] ? `?intent=${intent}` : '';
  return `/listings/${listingId}/contact${q}`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function openConversation(supabase: any, userId: string, listingId: string, intent: string): Promise<string> {
  const { data: listing } = await supabase.from('listings').select('id, seller_id').eq('id', listingId).maybeSingle();
  if (!listing) return '/listings';
  // 自分の出品には問い合わせ不可
  if (listing.seller_id === userId) return `/listings/${listingId}`;

  // 売り手にブロックされている場合は問い合わせ不可（どちら向きでも）。未導入でも妨げない。
  let blocked = false;
  try {
    const { data } = await supabase.rpc('is_blocked_between', { a: userId, b: listing.seller_id });
    blocked = data === true;
  } catch { blocked = false; }
  if (blocked) return `/listings/${listingId}?error=blocked`;

  // 既存スレッドを探す。なければ作成。
  const { data: existing } = await supabase
    .from('conversations').select('id').eq('listing_id', listingId).eq('buyer_id', userId).maybeSingle();
  let convId = existing?.id as string | undefined;
  if (!convId) {
    const { data: created, error } = await supabase
      .from('conversations')
      .insert({ listing_id: listingId, buyer_id: userId, seller_id: listing.seller_id })
      .select('id').single();
    if (error || !created) return `/listings/${listingId}?error=conversation`;
    convId = created.id as string;
  }

  // intent 指定時は定型メッセージを自動送信（会話を具体的なお願いから始められる）。
  const body = INTENT_MESSAGES[intent];
  if (body) await supabase.from('messages').insert({ conversation_id: convId, sender_id: userId, body });

  return `/messages/${convId}`;
}
