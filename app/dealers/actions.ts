'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { createNotification } from '@/lib/notifications';
import { maskContacts } from '@/lib/moderation';
import { CONSULT_TOPICS } from '@/lib/dealer-directory';


/**
 * 全国の加盟店ページから、お客様が加盟店に直接相談する。
 * 案件（source: PARTNER＝直接相談・手数料なし）を作り、チャットを開いて最初のメッセージを送る。
 */
export async function startDealerConsult(formData: FormData): Promise<void> {
  const dealerId = String(formData.get('dealer_id') ?? '');
  if (!dealerId) return;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent(`/dealers/${dealerId}#consult`)}`);

  const svc = createServiceClient();
  const { data: d } = await svc.from('dealers').select('id, name, owner_id, status').eq('id', dealerId).maybeSingle();
  const dealer = d as { id: string; name: string; owner_id: string; status: string } | null;
  if (!dealer || dealer.status !== 'approved') redirect('/dealers');
  if (dealer.owner_id === user.id) redirect(`/dealers/${dealerId}?self=1`);

  const topic = String(formData.get('topic') ?? CONSULT_TOPICS[0]);
  const car = [formData.get('maker'), formData.get('model')].map((v) => String(v ?? '').trim()).filter(Boolean).join(' ');
  const year = String(formData.get('year') ?? '').replace(/[^0-9]/g, '');
  const mileage = String(formData.get('mileage') ?? '').replace(/[^0-9]/g, '');
  const area = String(formData.get('area') ?? '').trim();
  const message = maskContacts(String(formData.get('message') ?? '').trim()).slice(0, 2000);

  const lines = [
    `【ご相談】${topic}`,
    car && `車：${car}${year ? `（${year}年式）` : ''}${mileage ? `・走行${Number(mileage).toLocaleString('ja-JP')}km` : ''}`,
    area && `地域：${area}`,
    message && `\n${message}`,
  ].filter(Boolean) as string[];
  const body = lines.join('\n');

  // 続けて押されたとき（5分以内・同じ内容）は、新しく作らずに前の相談を開く
  const { data: recent } = await svc
    .from('cases')
    .select('id')
    .eq('user_id', user.id).eq('partner_id', dealer.id).eq('detail', body)
    .gte('created_at', new Date(Date.now() - 5 * 60 * 1000).toISOString())
    .order('created_at').limit(1).maybeSingle();
  if (recent) {
    const { data: prev } = await svc.from('conversations').select('id').eq('case_id', (recent as { id: string }).id).limit(1).maybeSingle();
    redirect(prev ? `/messages/${(prev as { id: string }).id}?started=1` : '/dashboard/cases?created=1');
  }

  const { data: kase, error } = await svc
    .from('cases')
    .insert({
      type: topic.startsWith('買取') || topic.includes('査定') ? 'appraisal' : 'buyback',
      source: 'PARTNER',
      status: 'new',
      user_id: user.id,
      partner_id: dealer.id,
      title: `${car || 'お車'}：${topic}`,
      detail: body,
    })
    .select('id')
    .single();
  if (error || !kase) redirect(`/dealers/${dealerId}?error=1#consult`);
  const caseId = (kase as { id: string }).id;

  const { data: conv } = await svc
    .from('conversations')
    .insert({ case_id: caseId, listing_id: null, buyer_id: user.id, seller_id: dealer.owner_id })
    .select('id')
    .single();
  const convId = (conv as { id?: string } | null)?.id;
  if (convId) {
    await svc.from('messages').insert({ conversation_id: convId, sender_id: user.id, body });
    await svc.from('conversations').update({ last_message_at: new Date().toISOString() }).eq('id', convId);
  }

  await createNotification(
    dealer.owner_id, 'message', 'お客様から直接のご相談が届きました',
    `${car || 'お車'}：${topic}。当日中（できれば1時間以内）に返信しましょう。`,
    convId ? `/messages/${convId}` : '/dealer/cases',
  ).catch(() => {});

  revalidatePath('/dealer/cases');
  redirect(convId ? `/messages/${convId}?started=1` : '/dashboard/cases?created=1');
}
