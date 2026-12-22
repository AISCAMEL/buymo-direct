import Link from 'next/link';
import { requireAdmin } from '@/lib/admin';
import { PendingSubmitButton } from '@/components/admin/PendingSubmitButton';
import { liveDeps } from '@/lib/leads/pipeline';
import { parseInquiryResult } from '@/lib/leads/admin-result';
import { DEAL_STAGE_LABEL } from '@/lib/deal/core';
import { sampleDeal } from '@/lib/deal/sample';
import { planSteps } from '@/lib/step-mail/engine';
import { SEND_FROM_HOUR, SEND_UNTIL_HOUR, STAGE_MAX_DAYS, STEPS, inSendWindow, stepLabel, type MailStage } from '@/lib/step-mail/core';
import { liveConfig } from '@/lib/step-mail/live';
import { stepMail } from '@/lib/step-mail/messages';
import { JOB_CLS, JOB_LABEL, fmt, jobNote } from '../inquiries/labels';
import { sendStepSample, setStepMode } from './actions';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export const metadata = { title: 'ステップメール' };
const STAGES = Object.keys(STEPS) as MailStage[];

export default async function StepMailPage({ searchParams }: { searchParams: Promise<{ r?: string; step?: string; plan?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const deps = await liveDeps();
  const ready = await deps.store.ready();
  const now = new Date();
  const config = await liveConfig();
  const [plan, jobs] = await Promise.all([
    ready && sp.plan ? planSteps(deps, deps.step!).catch(() => null) : null,
    ready ? deps.store.jobsByKind('step_mail', null, 100).catch(() => []) : [],
  ]);
  const names = new Map((ready ? await deps.store.listLeads(null, 500) : []).map((l) => [l.id, l]));
  const [ps, pk] = (sp.step ?? 'contract:d0').split(':') as [MailStage, string];
  const stage = STEPS[ps] ? ps : 'contract';
  const step = STEPS[stage].find((s) => s.key === pk) ?? STEPS[stage][0];
  const preview = stepMail(sampleDeal(stage, now).view, stage, step.key, { name: '導線テスト', links: { deal: `/deal/sample?stage=${stage}`, status: '/status', stop: '#' } });
  const go = plan?.rows.filter((r) => r.decision.send) ?? [];
  const skip = plan?.rows.filter((r) => !r.decision.send) ?? [];
  const result = parseInquiryResult(sp.r);
  return (
    <div className="space-y-4 text-sm">
      <h1 className="text-xl font-bold">ステップメール（車買取）</h1>
      {result && <p role="status" className={`rounded-lg p-3 font-bold ${result.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>{result.msg}</p>}

      <section className="card space-y-3 p-4">
        <p className="text-base">いまの状態：<b className={config.on ? 'text-emerald-700' : 'text-red-700'}>{config.on ? '自動送信中' : '停止中'}</b>{config.reason && `（${config.reason}）`}</p>
        <ul className="list-disc space-y-0.5 pl-5 text-slate-600">
          <li>毎日10時ごろと17時ごろに確認し、{SEND_FROM_HOUR}時〜{SEND_UNTIL_HOUR}時だけ送ります。</li>
          <li>{fmt(config.since)} より後に段階へ入った案件だけが対象です（過去の案件へまとめて送りません）。</li>
          <li>同じ案件・同じ段階・同じ回は1度だけ。1案件・1宛先につき1日1通、全体で1日{config.cap}通まで。段階に入って{STAGE_MAX_DAYS}日を過ぎたら送りません。</li>
        </ul>
        <form action={setStepMode}><input type="hidden" name="mode" value={config.on ? 'off' : 'on'} /><PendingSubmitButton className="btn-outline">{config.on ? '全体を止める' : '自動送信を再開する'}</PendingSubmitButton></form>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-bold">いま動かしたら、だれに送るか（ドライラン）</h2>
        <p className="text-slate-600">確認だけで、メールは送りません。{!inSendWindow(now) && 'いまは送信時間外のため、実際の送信は次の9時以降です。'}</p>
        {!sp.plan ? <Link href="/admin/step-mail?plan=1" className="btn-primary">ドライランで確認する</Link> : !plan ? <p className="text-red-700">確認できませんでした。もう一度お試しください。</p> : (
          <>
            <p className="font-bold">送る予定：{go.length}件　送らない：{skip.length}件</p>
            <ul className="divide-y">{go.map((r) => r.decision.send && <li key={r.lead.id} className="py-2"><Link href={`/admin/deals/${r.lead.id}`} className="font-bold underline">{r.lead.name ?? '—'} 様</Link>（{r.lead.case_id}）　{DEAL_STAGE_LABEL[r.decision.stage]}・{r.decision.step.label}　→ {r.view?.action.title}</li>)}</ul>
            <details><summary className="cursor-pointer font-bold">送らない案件と理由</summary>
              <ul className="divide-y">{skip.map((r) => <li key={r.lead.id} className="py-1.5"><Link href={`/admin/inquiries/${r.lead.id}`} className="underline">{r.lead.name ?? '—'} 様</Link>（{r.lead.case_id}）　<span className="text-slate-600">{!r.decision.send && r.decision.reason}</span></li>)}</ul>
            </details>
          </>
        )}
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-bold">文面の確認（見本）</h2>
        <div className="flex flex-wrap gap-2">
          {STAGES.flatMap((s) => STEPS[s].map((x) => <Link key={`${s}${x.key}`} href={`/admin/step-mail?step=${s}:${x.key}`} className={`inline-flex min-h-11 items-center rounded-lg border px-3 ${s === stage && x.key === step.key ? 'border-navy-500 bg-navy-50 font-bold' : 'bg-white'}`}>{DEAL_STAGE_LABEL[s]}・{x.label}</Link>))}
        </div>
        <p>件名：<b>{preview.subject}</b></p>
        <div className="overflow-x-auto rounded-lg border bg-slate-50 p-3" dangerouslySetInnerHTML={{ __html: preview.html }} />
        <form action={sendStepSample}><input type="hidden" name="step" value={`${stage}:${step.key}`} /><PendingSubmitButton className="btn-outline" pendingText="送っています…">この見本を運営の通知先だけに送る</PendingSubmitButton></form>
      </section>

      <section className="card p-4">
        <h2 className="font-bold">送信の履歴（新しい順・100件まで）</h2>
        {jobs.length === 0 ? <p className="mt-2 text-slate-500">まだありません。</p> : (
          <ul className="divide-y">{jobs.map((j) => {
            const l = j.lead_id ? names.get(j.lead_id) : null;
            return <li key={j.id} className="flex flex-wrap items-center gap-2 py-2"><span className={`rounded px-2 py-0.5 text-xs ${JOB_CLS[j.status]}`}>{JOB_LABEL[j.status]}</span><span className="text-xs text-slate-500">{fmt(j.sent_at ?? j.created_at)}</span><b>{DEAL_STAGE_LABEL[j.payload.stage as MailStage] ?? ''}・{stepLabel(String(j.payload.stage), String(j.payload.step))}</b>{j.lead_id && <Link href={`/admin/deals/${j.lead_id}`} className="underline">{l?.name ?? '案件'} 様（{l?.case_id ?? '—'}）</Link>}{jobNote(j) && <span className="w-full text-xs text-slate-600">{jobNote(j)}</span>}</li>;
          })}</ul>
        )}
      </section>
    </div>
  );
}
