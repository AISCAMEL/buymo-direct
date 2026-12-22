// 取引メッセージの保存（サーバー側）。app/messages/[id]/actions.ts の sendMessage から使う。
// Supabase のクライアントは引数で受け取る（テストで差し替えられるように）。
import { analyzeMessage } from '@/lib/moderation';
import type { Message } from '@/lib/types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const SEND_ERRORS = {
  empty: 'メッセージを入力するか、写真・動画を選んでください。',
  login: 'ログインの有効期限が切れています。もう一度ログインしてから送信してください。',
  notFound: 'この取引メッセージが見つからないか、送信する権限がありません。',
  blocked: 'ブロック中のため、この相手とはメッセージを送受信できません。',
  failed: 'メッセージを保存できませんでした。時間をおいてもう一度お試しください。',
} as const;

export type SendInput = {
  conversationId: string;
  userId: string;
  body: string;
  attachmentUrl?: string | null;
  /** 画面側で送信ごとに付ける番号。同じ番号で再送されたら、新しく作らず保存済みの1件を返す。 */
  clientMessageId?: string | null;
};

export type SendOutcome =
  | { ok: false; error: string }
  | { ok: true; message: Message; duplicate: boolean; warning: string | null; recipientId: string; listingTitle: string | null; severe?: boolean };

/**
 * 参加者の確認 → ブロックの確認 → 保存。
 * 保存できたあとの処理（検知の記録・並び順・既読）が失敗しても、送信は成功として返す。
 */
export async function deliverMessage(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  getService: () => any,
  { conversationId, userId, body, attachmentUrl, clientMessageId }: SendInput
): Promise<SendOutcome> {
  const text = body.trim();
  if (!text && !attachmentUrl) return { ok: false, error: SEND_ERRORS.empty };

  const { data: conv, error: convErr } = await supabase
    .from('conversations')
    .select('buyer_id, seller_id, listings(title)')
    .eq('id', conversationId)
    .maybeSingle();
  if (convErr) {
    console.error('[messages] 会話の取得に失敗:', convErr.message);
    return { ok: false, error: SEND_ERRORS.failed };
  }
  if (!conv || (conv.buyer_id !== userId && conv.seller_id !== userId)) return { ok: false, error: SEND_ERRORS.notFound };
  const recipientId: string = conv.buyer_id === userId ? conv.seller_id : conv.buyer_id;
  const listingTitle: string | null = conv.listings?.title ?? null;

  // ブロック関係があれば送信不可（どちら向きでも）
  const { data: blocked } = await supabase.rpc('is_blocked_between', { a: userId, b: recipientId });
  if (blocked === true) return { ok: false, error: SEND_ERRORS.blocked };

  // 外部連絡先・直接取引誘導の検知＆マスキング（AIキー不要のルールベース）
  const mod = text ? analyzeMessage(text) : { level: 0 as const, reasons: [], masked: '', flagged: false };
  const id = clientMessageId && UUID.test(clientMessageId) ? clientMessageId : null;
  const warning = mod.flagged
    ? '安全のため、外部の連絡先は自動で伏せました。直接取引や、BUYMOを通さない前払い・振込のご案内はできません。お取引はBUYMO内で行ってください。'
    : null;

  // RLS（messages_insert_party）により、本人かつ当事者のみ保存できる
  const { data: inserted, error } = await supabase.from('messages').insert({
    ...(id ? { id } : {}),
    conversation_id: conversationId,
    sender_id: userId,
    body: mod.flagged ? mod.masked : text,
    attachment_url: attachmentUrl ?? null,
    flagged: mod.flagged,
    risk_level: mod.level,
  }).select('*').single();

  if (error?.code === '23505' && id) {
    // 同じ番号の再送（連打・通信が切れたあとの再送）：保存済みの1件を返す。通知などはくり返さない
    const { data: existing } = await supabase
      .from('messages').select('*')
      .eq('id', id).eq('conversation_id', conversationId).eq('sender_id', userId)
      .maybeSingle();
    if (existing) return { ok: true, message: existing as Message, duplicate: true, warning, recipientId, listingTitle };
  }
  if (error || !inserted) {
    console.error('[messages] 保存に失敗:', error?.code, error?.message);
    return { ok: false, error: error?.code === '42501' ? SEND_ERRORS.notFound : SEND_ERRORS.failed };
  }
  const message = inserted as Message;

  // ── ここから先は保存済み。失敗してもメッセージの送信は成功のまま ──
  // 検知時：原文＋理由を証拠として記録（本部のみ参照可・service role）
  if (mod.flagged) {
    await bestEffort('検知の記録', () => getService().from('moderation_events').insert({
      message_id: message.id,
      conversation_id: conversationId,
      actor_id: userId,
      kind: 'chat',
      level: mod.level,
      reasons: mod.reasons.join(' / '),
      original: text,
    }));
  }
  // 会話の最終時刻：DBのトリガー（bump_conversation）は送信者の権限で動き、conversations に更新のRLSが無いため
  // 更新されない。相手の未読バッジと一覧の並び順に使うので、ここで進める。
  await bestEffort('最終時刻の更新', () => getService().from('conversations')
    .update({ last_message_at: message.created_at })
    .eq('id', conversationId).lt('last_message_at', message.created_at));
  // 送信者側は既読（自分の送信が自分の未読にならないように）
  await bestEffort('既読の更新', () => supabase.rpc('mark_conversation_read', { p_conversation_id: conversationId }));

  return { ok: true, message, duplicate: false, warning, recipientId, listingTitle, severe: mod.level >= 3 };
}

async function bestEffort(label: string, run: () => PromiseLike<{ error?: { message?: string } | null }>) {
  try {
    const res = await run();
    if (res?.error) console.error(`[messages] ${label}に失敗:`, res.error.message);
  } catch (e) {
    console.error(`[messages] ${label}に失敗:`, e instanceof Error ? e.message : e);
  }
}
