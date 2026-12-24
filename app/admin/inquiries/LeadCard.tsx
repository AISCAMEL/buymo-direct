import Link from 'next/link';
import { STATUS_LABEL, isDeletedLead, type Job, type Lead } from '@/lib/leads/types';
import { followupsStopped } from '@/lib/leads/pipeline';
import { blockedMark } from '@/lib/leads/blocks';
import { LeadActions } from './LeadActions';
import { JOB, JOB_CLS, JOB_LABEL, KIND, fmt, jobNote } from './labels';

/** 対応中の申込1件のカード。just は、いま押した操作の結果（このカードの申込のとき） */
export function LeadCard({ lead: l, jobs, just }: { lead: Lead; jobs: Job[]; just: { ok: boolean; msg: string } | null }) {
  return (
    <li id={l.id} data-lead={l.id} className={`scroll-mt-24 rounded-lg border bg-white p-4 text-sm ${just ? (just.ok ? 'ring-2 ring-emerald-300' : 'ring-2 ring-red-300') : ''}`}>
      {/* 見出し（受付番号・お名前・内容）をタップすると詳細が開く。状態変更ボタンとは別の場所なので押し間違えない */}
      <Link href={`/admin/inquiries/${l.id}`} data-part="lead-open" className="-m-2 flex min-h-11 flex-wrap items-center gap-2 rounded-md p-2 hover:bg-slate-50 active:bg-slate-100">
        <span className="font-mono text-xs text-slate-500">{l.case_id}</span>
        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs">{KIND[l.kind] ?? l.kind}</span>
        <span className="font-bold text-teal-800 underline decoration-teal-300 underline-offset-2">{l.name ?? '—'} 様</span>
        <span className="text-slate-600">{l.summary}</span>
        {l.entries > 1 && <span className="rounded bg-violet-50 px-2 py-0.5 text-xs text-violet-700">受付{l.entries}回</span>}
        {isDeletedLead(l) && <span className="rounded bg-red-600 px-2 py-0.5 text-xs font-bold text-white">削除済み</span>}
        {blockedMark(l) && <span className="rounded bg-red-50 px-2 py-0.5 text-xs font-bold text-red-700">ブロック済み</span>}
        {followupsStopped(l) && <span className="rounded bg-slate-200 px-2 py-0.5 text-xs text-slate-700">後追い停止中</span>}
        <span className="ml-auto rounded bg-teal-50 px-2 py-0.5 text-xs text-teal-800" data-part="lead-status">{STATUS_LABEL[l.status]}（{fmt(l.status_at)}〜）</span>
        <span className="whitespace-nowrap text-xs font-bold text-teal-700">詳細を見る ›</span>
      </Link>
      {just && <p role="status" className={`mt-2 rounded px-2 py-1 text-xs font-bold ${just.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{just.msg}</p>}
      <p className="mt-1 text-xs text-slate-500">電話 {l.phone_norm ?? '—'}　メール {l.email_norm ?? '—'}　入口：{l.refs.filter((r) => r.table !== 'board').map((r) => r.source).join(' → ')}</p>
      <div className="mt-2 flex flex-wrap gap-1">
        {jobs.map((j) => (
          <span key={j.id} title={jobNote(j) ?? ''} className={`rounded px-2 py-0.5 text-xs ${JOB_CLS[j.status]}`}>{JOB[j.kind] ?? j.kind}：{JOB_LABEL[j.status]}</span>
        ))}
      </div>
      <div className="mt-3">
        <LeadActions lead={l} />
      </div>
    </li>
  );
}
