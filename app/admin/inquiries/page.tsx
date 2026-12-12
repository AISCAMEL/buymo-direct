import { requireAdmin } from '@/lib/admin';
import { SupabaseStore } from '@/lib/leads/store';
import { listAuditFailures } from '@/lib/leads/audit';
import { OPEN_STATUSES, STATUS_LABEL, type Job, type Lead, type LeadStatus } from '@/lib/leads/types';
import { liveTransport } from '@/lib/leads/transport';
import { resendAuditFailure, resendInquiryJob, setInquiryStatus } from './actions';

export const dynamic = 'force-dynamic';

const KIND: Record<string, string> = { kaitori: '車買取', haisha: '廃車買取', contact: 'お問い合わせ' };
const JOB: Record<string, string> = {
  gas: '案件ボード登録', gas_note: '案件ボードへメモ', autoreply_email: '自動返信メール', autoreply_line: '自動返信LINE',
  ops_email: '社内メール', slack: 'Slack通知', followup_email: '声かけメール', digest: '社内リマインド',
};
const JOB_CLS: Record<string, string> = {
  sent: 'bg-emerald-50 text-emerald-700', pending: 'bg-slate-100 text-slate-600', skipped: 'bg-slate-100 text-slate-500',
  failed: 'bg-amber-50 text-amber-700', dead: 'bg-red-50 text-red-700',
};
const JOB_LABEL: Record<string, string> = { sent: '送信済み', pending: '送信待ち', skipped: '送らず', failed: '再送待ち', dead: '要確認' };
const NEXT: LeadStatus[] = ['contacted', 'in_review', 'quoted', 'won', 'lost', 'closed'];
const fmt = (s: string) => new Date(s).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

export default async function InquiriesPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const store = new SupabaseStore();
  const ready = await store.ready();
  const tx = liveTransport;
  const channels = [
    ['自動返信メール', !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)],
    ['社内メール（OPS_EMAIL）', !!tx.opsEmail()],
    ['Slack #車買取', tx.slackConfigured()],
    ['案件ボード（GAS）', tx.gasConfigured()],
    ['公式LINE', !!process.env.LINE_MESSAGING_ACCESS_TOKEN],
  ] as const;

  let leads: Lead[] = [];
  let jobs = new Map<string, Job[]>();
  let problems: Job[] = [];
  if (ready) {
    leads = await store.listLeads(sp.all ? null : OPEN_STATUSES, 200);
    problems = await store.listJobs(['dead', 'failed'], 50);
    const all = await Promise.all(leads.map((l) => store.jobsForLead(l.id)));
    jobs = new Map(leads.map((l, i) => [l.id, all[i]]));
  }
  const audit = ready ? [] : (await listAuditFailures(50).catch(() => [])).filter((f) => !f.resolved);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">申込の一元管理</h1>
        <p className="mt-1 text-sm text-slate-600">買取LP・正式査定・マイページ・廃車LP・お問い合わせの申込を、同じお客様ごとに1件にまとめています。状態を「成約・見送り・完了」にすると後追いが止まります。</p>
      </div>

      <section className="flex flex-wrap gap-2 text-xs">
        {channels.map(([label, on]) => (
          <span key={label} className={`rounded-full px-3 py-1 ${on ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{label}：{on ? '接続済み' : '未設定'}</span>
        ))}
      </section>

      {!ready && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-bold">申込テーブル（inquiries）がまだ本番DBにありません。</p>
          <p className="mt-1">今は申込ごとにその場で送信し、失敗した送信だけを記録しています（下の一覧から再送できます）。重複の取りまとめ・後追い・状態管理は、データベースの更新（SUPABASE_DB_URL の登録 → 再デプロイ）で有効になります。</p>
        </div>
      )}

      {!ready && (
        <section>
          <h2 className="mb-2 font-bold">送信に失敗したもの（{audit.length}件）</h2>
          {audit.length === 0 ? <p className="text-sm text-slate-500">ありません。</p> : (
            <ul className="divide-y rounded-lg border bg-white text-sm">
              {audit.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center gap-3 p-3">
                  <span className="text-slate-500">{fmt(f.created_at)}</span>
                  <span className="font-bold">{JOB[f.kind] ?? f.kind}</span>
                  <span>{f.caseId ?? '—'} {f.name ?? ''}</span>
                  <span className="text-xs text-red-700">{f.error}</span>
                  <span className="text-xs text-slate-500">{f.attempts}回</span>
                  <form action={resendAuditFailure}><input type="hidden" name="id" value={f.id} /><button className="rounded border px-2 py-1 text-xs hover:bg-slate-50">再送</button></form>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {ready && problems.length > 0 && (
        <section>
          <h2 className="mb-2 font-bold text-red-700">送信できていないもの（{problems.length}件）</h2>
          <ul className="divide-y rounded-lg border border-red-200 bg-white text-sm">
            {problems.map((j) => {
              const l = leads.find((x) => x.id === j.lead_id);
              return (
                <li key={j.id} className="flex flex-wrap items-center gap-3 p-3">
                  <span className={`rounded px-2 py-0.5 text-xs ${JOB_CLS[j.status]}`}>{JOB_LABEL[j.status]}</span>
                  <span className="font-bold">{JOB[j.kind] ?? j.kind}</span>
                  <span>{l ? `${l.case_id ?? ''} ${l.name ?? ''}` : ''}</span>
                  <span className="text-xs text-red-700">{j.last_error}</span>
                  <span className="text-xs text-slate-500">{j.attempts}回・次回 {fmt(j.next_attempt_at)}</span>
                  <form action={resendInquiryJob}><input type="hidden" name="id" value={j.id} /><button className="rounded border px-2 py-1 text-xs hover:bg-slate-50">今すぐ再送</button></form>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {ready && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold">{sp.all ? 'すべての申込' : '対応中の申込'}（{leads.length}件）</h2>
            <a href={sp.all ? '/admin/inquiries' : '/admin/inquiries?all=1'} className="text-xs text-teal-700 underline">{sp.all ? '対応中だけ' : '完了も含めて見る'}</a>
          </div>
          <ul className="space-y-3">
            {leads.map((l) => (
              <li key={l.id} id={l.id} className="rounded-lg border bg-white p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-slate-500">{l.case_id}</span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs">{KIND[l.kind] ?? l.kind}</span>
                  <span className="font-bold">{l.name ?? '—'} 様</span>
                  <span className="text-slate-600">{l.summary}</span>
                  {l.entries > 1 && <span className="rounded bg-violet-50 px-2 py-0.5 text-xs text-violet-700">受付{l.entries}回</span>}
                  <span className="ml-auto rounded bg-teal-50 px-2 py-0.5 text-xs text-teal-800">{STATUS_LABEL[l.status]}（{fmt(l.status_at)}〜）</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">電話 {l.phone_norm ?? '—'}　メール {l.email_norm ?? '—'}　入口：{l.refs.filter((r) => r.table !== 'board').map((r) => r.source).join(' → ')}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {(jobs.get(l.id) ?? []).map((j) => (
                    <span key={j.id} title={j.last_error ?? ''} className={`rounded px-2 py-0.5 text-xs ${JOB_CLS[j.status]}`}>{JOB[j.kind] ?? j.kind}：{JOB_LABEL[j.status]}</span>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-1">
                  {NEXT.filter((s) => s !== l.status).map((s) => (
                    <form key={s} action={setInquiryStatus}>
                      <input type="hidden" name="id" value={l.id} /><input type="hidden" name="status" value={s} />
                      <button className="rounded border px-2 py-1 text-xs hover:bg-slate-50">{STATUS_LABEL[s]}にする</button>
                    </form>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
