import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, MessageSquare } from 'lucide-react';
import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { formatDateTime } from '@/lib/format';
import { skillLabel } from '@/lib/cases';

export const dynamic = 'force-dynamic';

type Conv = {
  id: string;
  buyer_id: string;
  seller_id: string;
  listing?: { title?: string | null } | null;
  case?: { case_no?: number; type?: string; title?: string | null } | null;
  buyer?: { display_name?: string | null } | null;
  seller?: { display_name?: string | null } | null;
};
type Msg = { id: string; sender_id: string; body: string; created_at: string; attachment_url?: string | null };
type Event = { id: string; message_id: string | null; actor_id: string | null; level: number; reasons: string | null; original: string | null; created_at: string };
type Rep = { id: string; reporter_id: string; reason: string; status: string; created_at: string };

export default async function AdminMessageDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const supabase = createServiceClient();

  const { data: convData } = await supabase
    .from('conversations')
    .select('id, buyer_id, seller_id, listing:listings(title), case:cases(case_no, type, title), buyer:profiles!conversations_buyer_id_fkey(display_name), seller:profiles!conversations_seller_id_fkey(display_name)')
    .eq('id', id)
    .maybeSingle();
  const conv = convData as unknown as Conv | null;
  if (!conv) notFound();

  const { data: msgData } = await supabase
    .from('messages')
    .select('id, sender_id, body, created_at, attachment_url')
    .eq('conversation_id', id)
    .order('created_at', { ascending: true });
  const messages = (msgData ?? []) as Msg[];

  // 検知の記録（伏せ字にする前の原文）・通報・ブロック。どれも本部だけが見られる
  const pair = [conv.buyer_id, conv.seller_id];
  const [evRes, repRes, blkRes] = await Promise.all([
    supabase.from('moderation_events').select('id, message_id, actor_id, level, reasons, original, created_at').eq('conversation_id', id).order('created_at', { ascending: true }),
    supabase.from('reports').select('id, reporter_id, reason, status, created_at').eq('target_type', 'user').in('target_id', pair).in('reporter_id', pair).order('created_at', { ascending: false }),
    supabase.from('user_blocks').select('blocker_id').in('blocker_id', pair).in('blocked_id', pair),
  ]);
  const events = (evRes.data ?? []) as Event[];
  const reports = (repRes.data ?? []) as Rep[];
  const blocks = (blkRes.data ?? []) as { blocker_id: string }[];
  const byMessage = new Map(events.filter((e) => e.message_id).map((e) => [e.message_id as string, e]));

  const buyerName = conv.buyer?.display_name ?? '購入者';
  const sellerName = conv.seller?.display_name ?? '出品者';
  const isCase = !!conv.case;
  const headerTitle = isCase
    ? `【案件】${conv.case?.title ?? skillLabel(conv.case?.type ?? 'other')}`
    : (conv.listing?.title ?? '（車両情報なし）');
  const buyerRole = isCase ? '依頼者' : '購入者';
  const sellerRole = isCase ? '加盟店' : '出品者';

  return (
    <div className="max-w-3xl space-y-5">
      <Link href="/admin/messages" className="inline-flex items-center gap-1 text-sm font-bold text-slate-500 hover:text-slate-700">
        <ArrowLeft className="h-4 w-4" /> チャット監視一覧
      </Link>

      <div className="card p-5">
        <h1 className="text-lg font-black text-navy-800">{headerTitle}</h1>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="mb-0.5 text-xs text-slate-400">{buyerRole}</p>
            <p className="font-bold text-navy-800">{buyerName}</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="mb-0.5 text-xs text-slate-400">{sellerRole}</p>
            <p className="font-bold text-navy-800">{sellerName}</p>
          </div>
        </div>
      </div>

      {(reports.length > 0 || blocks.length > 0) && (
        <div className="card border-red-200 bg-red-50 p-4 text-sm">
          <p className="font-bold text-red-700">この2人の間の通報・ブロック</p>
          <ul className="mt-1 space-y-1 text-slate-700">
            {reports.map((r) => (
              <li key={r.id}>{formatDateTime(r.created_at)}　{r.reporter_id === conv.buyer_id ? buyerName : sellerName}さんが通報：{r.reason}</li>
            ))}
            {blocks.map((b) => (
              <li key={b.blocker_id}>{b.blocker_id === conv.buyer_id ? buyerName : sellerName}さんが相手をブロック中</li>
            ))}
          </ul>
          <Link href="/admin/reports" className="mt-2 inline-block font-bold text-red-700 underline">通報の対応へ</Link>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
          <MessageSquare className="h-4 w-4 text-slate-400" />
          <span className="font-bold text-slate-700">メッセージ（{messages.length}件）</span>
          <span className="ml-auto rounded-full bg-slate-50 px-2 py-0.5 text-xs text-slate-400">本部閲覧モード（読み取り専用）</span>
        </div>
        <div className="divide-y divide-slate-50">
          {messages.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500">メッセージはありません。</p>
          ) : messages.map((m) => {
            const isBuyer = m.sender_id === conv.buyer_id;
            const ev = byMessage.get(m.id);
            return (
              <div key={m.id} className="p-4">
                <div className="mb-1.5 flex items-center gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${isBuyer ? 'bg-navy-100 text-navy-700' : 'bg-emerald-100 text-emerald-700'}`}>
                    {isBuyer ? `${buyerRole}: ${buyerName}` : `${sellerRole}: ${sellerName}`}
                  </span>
                  <span className="text-xs text-slate-400">{formatDateTime(m.created_at)}</span>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{m.body}</p>
                {m.attachment_url && /^https:\/\//.test(m.attachment_url) && (
                  <a href={m.attachment_url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-bold text-navy-600 underline">添付（写真・動画）を開く</a>
                )}
                {ev && (
                  <div className={`mt-2 rounded-lg p-3 text-xs ${ev.level >= 3 ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-800'}`}>
                    <p className="font-bold">{ev.level >= 3 ? '重大' : '注意'}：{ev.reasons}</p>
                    {ev.original && ev.original !== m.body && <p className="mt-1 whitespace-pre-wrap">伏せる前の文：{ev.original}</p>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
