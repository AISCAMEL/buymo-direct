import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { SupabaseStore } from '@/lib/leads/store';
import { STATUS_LABEL, deletedMark } from '@/lib/leads/types';
import { parseInquiryResult } from '@/lib/leads/admin-result';
import { PendingSubmitButton } from '@/components/admin/PendingSubmitButton';
import { deleteInquiry, restoreInquiry } from '../../actions';
import { KIND, fmt } from '../../labels';

export const dynamic = 'force-dynamic';
export const metadata = { title: '申込を削除', robots: { index: false, follow: false } };

const isId = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** 削除の確認画面：対象を確かめてから論理削除する（データは残り、削除済み一覧から戻せる） */
export default async function DeleteConfirmPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ r?: string; back?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  if (!isId(id)) notFound();
  const store = new SupabaseStore();
  if (!(await store.ready())) notFound();
  const lead = await store.getLead(id);
  if (!lead) notFound();
  const result = parseInquiryResult(sp.r);
  const deleted = deletedMark(lead);
  const cancelHref = sp.back === 'detail' ? `/admin/inquiries/${lead.id}` : '/admin/inquiries';

  return (
    <div className="space-y-4 text-sm">
      <Link href={cancelHref} className="inline-flex min-h-11 items-center text-teal-700 underline">‹ 戻る</Link>

      {result && <p role="status" data-part="inquiry-result" className={`rounded-lg border p-3 font-bold ${result.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`}>{result.msg}</p>}

      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-900">
        <h1 className="text-lg font-bold">{deleted ? 'この申込は削除済みです' : 'この申込を削除しますか？'}</h1>
        <p className="mt-1">
          削除すると「対応中の申込」と「すべての申込」の一覧から外れ、まだ送っていない後追いメール・ステップメールは止まります。
          <b>データ自体は消えません。</b>あとから<Link className="underline" href="/admin/inquiries?deleted=1">「削除済み」一覧</Link>で戻せます（状態は削除前のまま戻ります）。
          元の受付（査定・廃車・お問い合わせ等）や案件ボードの記録はこの操作では消えません。
        </p>
        {deleted && <p className="mt-1 font-bold">削除日時：{fmt(deleted.at)}</p>}
      </div>

      <section className="space-y-2 rounded-lg border bg-white p-4" data-part="delete-target">
        <h2 className="font-bold">削除する申込</h2>
        <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
          <dt className="text-slate-500">受付番号</dt><dd className="font-mono">{lead.case_id ?? '—'}</dd>
          <dt className="text-slate-500">種類・状態</dt><dd>{KIND[lead.kind] ?? lead.kind}・{STATUS_LABEL[lead.status]}</dd>
          <dt className="text-slate-500">申込者名</dt><dd className="text-base font-bold">{lead.name ?? '—'} 様</dd>
          <dt className="text-slate-500">メール</dt><dd className="break-all font-bold">{lead.email_norm ?? '—'}</dd>
          <dt className="text-slate-500">電話</dt><dd className="font-bold">{lead.phone_norm ?? '—'}</dd>
          <dt className="text-slate-500">受付</dt><dd>{fmt(lead.created_at)}（受付{lead.entries}回）</dd>
          <dt className="text-slate-500">入口</dt><dd>{lead.refs.filter((r) => r.table !== 'board').map((r) => r.source).join(' → ') || '—'}</dd>
          <dt className="text-slate-500">内容</dt><dd className="font-bold">{lead.summary ?? '—'}</dd>
        </dl>
      </section>

      {deleted ? (
        <form action={restoreInquiry} className="flex flex-wrap items-center gap-3 rounded-lg border bg-white p-4">
          <input type="hidden" name="id" value={lead.id} />
          <PendingSubmitButton className="min-h-11 rounded-lg bg-teal-700 px-4 py-2 font-bold text-white hover:bg-teal-800" pendingText="戻しています…">申込を戻す</PendingSubmitButton>
          <Link href="/admin/inquiries?deleted=1" className="min-h-11 rounded-lg border px-4 py-2.5 text-slate-700 hover:bg-slate-50">削除済み一覧へ</Link>
        </form>
      ) : (
        <form action={deleteInquiry} className="space-y-4 rounded-lg border bg-white p-4" data-part="delete-form">
          <input type="hidden" name="id" value={lead.id} />
          <label className="flex items-start gap-2 rounded-lg bg-red-50 p-3 font-bold text-red-900">
            <input type="checkbox" name="confirm" value="1" required className="mt-0.5 h-4 w-4" />
            <span>上の受付番号・申込者・内容を確認しました。この申込を削除します。</span>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <PendingSubmitButton className="min-h-11 rounded-lg bg-red-600 px-4 py-2 font-bold text-white hover:bg-red-700" pendingText="削除しています…">削除する</PendingSubmitButton>
            <Link href={cancelHref} className="min-h-11 rounded-lg border px-4 py-2.5 text-slate-700 hover:bg-slate-50">やめる</Link>
          </div>
        </form>
      )}
    </div>
  );
}
