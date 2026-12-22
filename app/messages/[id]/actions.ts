'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { sendPushToUser } from '@/lib/push';
import { deliverMessage, SEND_ERRORS } from '@/lib/message-send';
import { alertOps, escapeHtml } from '@/lib/ops-alert';
import { sendNewMessageEmail } from '@/lib/email';
import { lineUserIdFromEmail } from '@/lib/line';
import { verifyChatAttachment } from '@/lib/chat-attachment';
import type { Message } from '@/lib/types';

export type SendMessageResult = { error: string | null; message?: Message; warning?: string | null };

/**
 * スレッドにメッセージを送信。参加者の確認と RLS により当事者のみ許可される。
 * clientMessageId は送信ごとの番号。同じ番号での再送は1件にまとまる（二重送信の防止）。
 */
export async function sendMessage(
  conversationId: string,
  body: string,
  attachmentUrl?: string | null,
  clientMessageId?: string | null
): Promise<SendMessageResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: SEND_ERRORS.login };

    let attachedLabel = '画像';
    if (attachmentUrl) {
      const v = await verifyChatAttachment(attachmentUrl, { conversationId, userId: user.id }, process.env.NEXT_PUBLIC_SUPABASE_URL);
      if (!v.ok) return { error: v.error };
      if (v.kind === 'video') attachedLabel = '動画';
    }

    const res = await deliverMessage(supabase, createServiceClient, {
      conversationId, userId: user.id, body, attachmentUrl, clientMessageId,
    });
    if (!res.ok) return { error: res.error };

    // 相手への通知は、返事を返したあとに送る（通知の遅れ・失敗を送信の結果に影響させない）
    if (!res.duplicate) {
      const title = res.listingTitle ?? '車両';
      after(async () => {
        try {
          await sendPushToUser(res.recipientId, {
            title: '新着メッセージ',
            body: res.message.body ? `${title}: ${res.message.body.slice(0, 60)}` : `${title}: ${attachedLabel}が届きました`,
            url: `/messages/${conversationId}`,
          });
        } catch (e) {
          console.error('[messages] 通知に失敗:', e instanceof Error ? e.message : e);
        }
      });
      // メール：本番だけ。未読がたまっている間は最初の1通だけ送る
      after(async () => {
        try {
          if (process.env.VERCEL_ENV !== 'production') return;
          const svc = createServiceClient();
          const [{ data: conv }, { data: prof }, { data: me }] = await Promise.all([
            svc.from('conversations').select('buyer_id, buyer_last_read_at, seller_last_read_at').eq('id', conversationId).maybeSingle(),
            svc.from('profiles').select('notify_message').eq('id', res.recipientId).maybeSingle(),
            svc.from('profiles').select('display_name').eq('id', user.id).maybeSingle(),
          ]);
          if (!conv || prof?.notify_message === false) return;
          const readAt = conv.buyer_id === res.recipientId ? conv.buyer_last_read_at : conv.seller_last_read_at;
          const { count, error } = await svc.from('messages').select('id', { count: 'exact', head: true })
            .eq('conversation_id', conversationId).eq('sender_id', user.id).gt('created_at', readAt).neq('id', res.message.id);
          if (error || (count ?? 0) > 0) return;
          const { data: u } = await svc.auth.admin.getUserById(res.recipientId);
          const email = u?.user?.email;
          if (!email || lineUserIdFromEmail(email)) return; // LINE会員の仮アドレスには送らない
          await sendNewMessageEmail(email, {
            fromName: escapeHtml(me?.display_name ?? 'お相手'),
            listingTitle: escapeHtml(title),
            preview: escapeHtml(res.message.body?.slice(0, 60) || `${attachedLabel}が届きました`),
            conversationId,
          });
        } catch (e) {
          console.error('[messages] メール通知に失敗:', e instanceof Error ? e.message : e);
        }
      });
    }

    // 重大な検知は本部へ知らせる（本文は載せない。同じ会話で1時間に1回まで）
    if (!res.duplicate && res.severe) {
      after(async () => {
        try {
          const { count } = await createServiceClient().from('moderation_events').select('id', { count: 'exact', head: true })
            .eq('conversation_id', conversationId).gte('level', 3).gte('created_at', new Date(Date.now() - 3_600_000).toISOString());
          if ((count ?? 0) > 1) return;
          await alertOps('取引メッセージで重大な検知がありました', ['直接取引・前払いなどの誘導が疑われるメッセージです。内容は管理画面でご確認ください。'], `/admin/messages/${conversationId}`);
        } catch (e) {
          console.error('[messages] 本部への連絡に失敗:', e instanceof Error ? e.message : e);
        }
      });
    }

    revalidatePath(`/messages/${conversationId}`);
    return { error: null, message: res.message, warning: res.warning };
  } catch (e) {
    console.error('[messages] 送信に失敗:', e instanceof Error ? e.message : e);
    return { error: SEND_ERRORS.failed };
  }
}

/** 会話の相手をブロックする（売り手→買い手など）。以後、双方で送受信・会話開始が不可に。 */
export async function blockCounterparty(conversationId: string, reason?: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: '未ログインです' };
  const { data: conv } = await supabase
    .from('conversations').select('buyer_id, seller_id').eq('id', conversationId).maybeSingle();
  if (!conv) return { error: '会話が見つかりません' };
  if (conv.buyer_id !== user.id && conv.seller_id !== user.id) return { error: '権限がありません' };
  const other = conv.buyer_id === user.id ? conv.seller_id : conv.buyer_id;
  const { error } = await supabase
    .from('user_blocks')
    .upsert({ blocker_id: user.id, blocked_id: other, reason: reason?.trim() || null }, { onConflict: 'blocker_id,blocked_id' });
  if (error) return { error: error.message };
  revalidatePath(`/messages/${conversationId}`);
  return { error: null };
}

/** ブロックを解除する。 */
export async function unblockCounterparty(conversationId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: '未ログインです' };
  const { data: conv } = await supabase
    .from('conversations').select('buyer_id, seller_id').eq('id', conversationId).maybeSingle();
  if (!conv) return { error: '会話が見つかりません' };
  const other = conv.buyer_id === user.id ? conv.seller_id : conv.buyer_id;
  const { error } = await supabase
    .from('user_blocks').delete().eq('blocker_id', user.id).eq('blocked_id', other);
  if (error) return { error: error.message };
  revalidatePath(`/messages/${conversationId}`);
  return { error: null };
}
