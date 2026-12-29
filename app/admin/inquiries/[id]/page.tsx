import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { SupabaseStore } from '@/lib/leads/store';
import { STATUS_LABEL, deletedMark } from '@/lib/leads/types';
import { followupsStopped } from '@/lib/leads/pipeline';
import { BLOCK_KIND_LABEL, blockedMark } from '@/lib/leads/blocks';
import { parseInquiryResult } from '@/lib/leads/admin-result';
import { LeadActions } from '../LeadActions';
import { OmakaseLinks } from '../OmakaseLinks';
import { VehicleDetailCard } from '../VehicleDetailCard';
import { JOB, JOB_CLS, JOB_LABEL, KIND, fmt, jobNote, jobNoteCls } from '../labels';

export const dynamic = 'force-dynamic';
export const metadata = { title: '申込の詳細', robots: { index: false, follow: false } };

const isId = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** 申込の一元管理：1件の詳細（一覧のカードの見出しから開く） */
export default async function InquiryDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ r?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  if (!isId(id)) notFound();
  const store = new SupabaseStore();
  if (!(await store.ready())) notFound();
  const lead = await store.getLead(id);
  if (!lead) notFound();
  const jobs = await store.jobsForLead(lead.id);
  const result = parseInquiryResult(sp.r);
  const tel = lead.phone_norm ?? '';
  const mark = blockedMark(lead);
  const deleted = deletedMark(lead);

  return (
    <div className="space-y-4 text-sm">
      <Link href={`/admin/inquiries#${lead.id}`} className="inline-flex min-h-11 items-center text-teal-700 underline">‹ 申込の一覧に戻る</Link>

      {result && (
        <p role="status" data-part="inquiry-result" className={`fixed inset-x-3 bottom-3 z-50 rounded-lg border p-3 font-bold shadow-lg sm:static sm:font-normal sm:shadow-none ${result.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`}>{result.msg}</p>
      )}

      <section className="space-y-3 rounded-lg border bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-slate-500">{lead.case_id}</span>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs">{KIND[lead.kind] ?? lead.kind}</span>
          {deleted && <span className="rounded bg-red-600 px-2 py-0.5 text-xs font-bold text-white">削除済み</span>}
          {mark && <span className="rounded bg-red-50 px-2 py-0.5 text-xs font-bold text-red-700">ブロック済み</span>}
          {followupsStopped(lead) && <span className="rounded bg-slate-200 px-2 py-0.5 text-xs text-slate-700">後追い停止中</span>}
          <span className="ml-auto rounded bg-teal-50 px-2 py-0.5 text-xs text-teal-800" data-part="lead-status">{STATUS_LABEL[lead.status]}（{fmt(lead.status_at)}〜）</span>
        </div>
        <h1 className="text-xl font-bold">{lead.name ?? '—'} 様</h1>
        {deleted && (
          <p className="rounded bg-red-50 px-2 py-1 text-xs text-red-800" data-part="deleted-note">
            この申込は削除済みです（{fmt(deleted.at)}）。一覧には出ません。下の「申込を戻す」で元に戻せます。
          </p>
        )}
        {mark && (
          <p className="rounded bg-red-50 px-2 py-1 text-xs text-red-800" data-part="blocked-note">
            {mark.via === 'arrival' ? 'ブロック中の相手から届いた申込です。自動返信・社内通知・案件ボード登録は送っていません' : 'この申込からブロックを登録しました'}（{BLOCK_KIND_LABEL[mark.kind]} {mark.kind === 'domain' ? `@${mark.value}` : mark.value}・{fmt(mark.at)}）。<Link className="underline" href="/admin/inquiries/blocks">ブロック一覧</Link>
          </p>
        )}
        {lead.summary && <p className="text-slate-700">{lead.summary}</p>}
        {lead.kind === 'kaitori' && !mark && <Link href={`/admin/contracts/new?type=kaitori&from=inquiries:${lead.id}`} data-part="make-contract" className="btn-outline">買取の電子契約書を作る</Link>}
        {lead.kind === 'kaitori' && !mark && <Link href={`/admin/deals/${lead.id}`} data-part="open-deal" className="btn-outline ml-2">契約・引渡し・支払いの画面</Link>}
        <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
          <dt className="text-slate-500">電話</dt>
          <dd>{tel ? <a className="text-teal-700 underline" href={`tel:${tel}`}>{tel}</a> : '—'}</dd>
          <dt className="text-slate-500">メール</dt>
          <dd className="break-all">{lead.email_norm ? <a className="text-teal-700 underline" href={`mailto:${lead.email_norm}`}>{lead.email_norm}</a> : '—'}</dd>
          <dt className="text-slate-500">受付</dt>
          <dd>{fmt(lead.created_at)}（受付{lead.entries}回）</dd>
          <dt className="text-slate-500">最終更新</dt>
          <dd>{fmt(lead.updated_at)}</dd>
        </dl>
      </section>

      <OmakaseLinks lead={lead} />

      <VehicleDetailCard lead={lead} jobs={jobs} />

      <section className="rounded-lg border bg-white p-4">
        <h2 className="mb-2 font-bold">{deleted ? '削除の取り消し' : '状態を変える'}</h2>
        <LeadActions lead={lead} back="detail" />
      </section>

      <section className="rounded-lg border bg-white p-4">
        <h2 className="mb-2 font-bold">入口（受付の記録）</h2>
        {lead.refs.length === 0 ? <p className="text-slate-500">ありません。</p> : (
          <ol className="space-y-1">
            {lead.refs.map((r, i) => (
              <li key={`${r.table}-${r.id ?? i}`} className="flex flex-wrap gap-2"><span className="text-slate-500">{fmt(r.at)}</span>{r.table === 'ops_applications' && r.id ? <Link href={`/admin/omakase/${r.id}`} className="font-bold text-teal-700 underline">{r.source}</Link> : <span className="font-bold">{r.source}</span>}<span className="text-xs text-slate-400">{r.table}</span></li>
            ))}
          </ol>
        )}
      </section>

      <section className="rounded-lg border bg-white p-4">
        <h2 className="mb-2 font-bold">連絡・通知（{jobs.length}件）</h2>
        {jobs.length === 0 ? <p className="text-slate-500">ありません。</p> : (
          <ul className="divide-y">
            {jobs.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center gap-2 py-2">
                <span className={`rounded px-2 py-0.5 text-xs ${JOB_CLS[j.status]}`}>{JOB_LABEL[j.status] ?? j.status}</span>
                <span className="font-bold">{JOB[j.kind] ?? j.kind}</span>
                <span className="text-xs text-slate-500">{j.sent_at ? `送信 ${fmt(j.sent_at)}` : `予定 ${fmt(j.next_attempt_at)}`}・{j.attempts}回</span>
                {jobNote(j) && <span className={`w-full text-xs ${jobNoteCls(j.status)}`}>{jobNote(j)}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
