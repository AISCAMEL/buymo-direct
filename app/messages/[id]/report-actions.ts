'use server';

import { after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { alertOps } from '@/lib/ops-alert';
import { CHAT_REPORT_REASONS } from '@/lib/report-reasons';

/** 取引メッセージの相手を本部に通報する。会話の当事者だけが使える。 */
export async function reportConversation(conversationId: string, reason: string, detail: string): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: '通報にはログインが必要です' };
  if (!CHAT_REPORT_REASONS.includes(reason)) return { error: '理由を選択してください' };

  const svc = createServiceClient();
  const { data: conv } = await svc.from('conversations').select('buyer_id, seller_id').eq('id', conversationId).maybeSingle();
  if (!conv || (conv.buyer_id !== user.id && conv.seller_id !== user.id)) return { error: 'この取引メッセージは通報できません' };
  const other = conv.buyer_id === user.id ? conv.seller_id : conv.buyer_id;

  const link = `/admin/messages/${conversationId}`;
  // 対応が終わっていない同じ通報があれば、増やさない
  const { data: dup } = await svc.from('reports').select('id').eq('reporter_id', user.id).eq('target_id', other)
    .eq('reason', reason).in('status', ['open', 'reviewing']).like('detail', `%${link}`).limit(1);
  if (dup?.length) return { error: null };

  const { error } = await svc.from('reports').insert({
    reporter_id: user.id,
    target_type: 'user',
    target_id: other,
    reason,
    detail: [detail.trim().slice(0, 1000), `取引メッセージ：${link}`].filter(Boolean).join('\n'),
    status: 'open',
  });
  if (error) {
    console.error('[reports] 取引メッセージの通報に失敗:', error.message);
    return { error: '通報を送信できませんでした。時間をおいてもう一度お試しください。' };
  }
  after(() => alertOps(`【通報】取引メッセージ - ${reason}`, [`理由：${reason}`, '会話の内容は管理画面でご確認ください。'], link));
  return { error: null };
}
