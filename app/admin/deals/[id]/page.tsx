import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { PendingSubmitButton } from '@/components/admin/PendingSubmitButton';
import { DealPanel } from '@/components/deal/DealPanel';
import { followupsStopped } from '@/lib/leads/pipeline';
import { parseInquiryResult } from '@/lib/leads/admin-result';
import { SupabaseStore } from '@/lib/leads/store';
import { DEAL_STAGE_LABEL, DOC_STATE_LABEL, SET_STAGES, buildDealView, dealRecord, siteStage, type DocState } from '@/lib/deal/core';
import { contractsForLeads, loadDealLead, loadFacts } from '@/lib/deal/service';
import { optoutAt, stepLabel } from '@/lib/step-mail/core';
import { JOB_CLS, JOB_LABEL, fmt, jobNote } from '../../inquiries/labels';
import { saveDeal, setDealMail, setDealStage } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: '契約・引渡し・支払い（案件）' };

export default async function AdminDealPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ r?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const lead = await loadDealLead(id);
  if (!lead) notFound();
  const contract = (await contractsForLeads([lead])).get(lead.id) ?? null;
  const [facts, jobs] = await Promise.all([loadFacts(lead, { contract }), new SupabaseStore().jobsForLead(id)]);
  const view = buildDealView(lead, facts, new Date());
  const site = siteStage(lead, facts.contract).stage;
  const d = dealRecord(lead);
  const result = parseInquiryResult((await searchParams).r);
  const mails = jobs.filter((j) => j.kind === 'step_mail');
  const out = optoutAt(lead);
  const rev = <><input type="hidden" name="id" value={lead.id} /><input type="hidden" name="rev" value={lead.updated_at} /></>;
  const contractHref = contract ? `/admin/contracts/${contract.id}` : `/admin/contracts/new?type=kaitori&from=inquiries:${lead.id}`;
  return (
    <div className="space-y-4 text-sm">
      <Link href="/admin/deals" className="inline-flex min-h-11 items-center text-teal-700 underline">‹ 契約・引渡し・支払いの一覧</Link>
      <h1 className="text-xl font-bold">{lead.name ?? '—'} 様</h1>
      {result && <p role="status" className={`rounded-lg p-3 font-bold ${result.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>{result.msg}</p>}
      {facts.board === 'error' && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">案件ボードにつながらないため、サイトの記録だけで表示しています。</p>}
      {view.stage !== site && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">案件ボードの段階（{DEAL_STAGE_LABEL[view.stage]}）が、サイトの記録（{DEAL_STAGE_LABEL[site]}）より進んでいます。お客様には案件ボードの段階を見せています。下の「段階を変える」でそろえてください。</p>}

      <section className="card space-y-3 p-4">
        <h2 className="font-bold">段階を変える</h2>
        <div className="flex flex-wrap gap-2">
          {SET_STAGES.map((s) => (
            <form key={s} action={setDealStage}>{rev}<input type="hidden" name="stage" value={s} />
              <PendingSubmitButton className={`min-h-11 rounded-lg border px-4 font-bold ${s === site ? 'border-navy-500 bg-navy-50' : 'bg-white hover:bg-slate-50'}`}>{DEAL_STAGE_LABEL[s]}{s === 'done' ? '（支払い済み）' : ''}{s === site ? '・いまここ' : ''}</PendingSubmitButton>
            </form>
          ))}
        </div>
        <p className="text-xs text-slate-500">申込の一元管理の状態も「成約」「完了」に変わります。段階が進むと、前の段階のリマインドは止まり、次の送信時刻（10時・17時ごろ）に新しい段階のご案内メールが送られます。</p>
        <div className="flex flex-wrap gap-2 border-t pt-3">
          <Link href={contractHref} className="btn-outline">{contract ? '電子契約を開く' : '買取の電子契約書を作る'}</Link>
          <Link href={`/admin/inquiries/${lead.id}`} className="btn-outline">申込の詳細</Link>
          <Link href="/admin/kyc" className="btn-outline">本人確認審査</Link>
        </div>
      </section>

      <form key={lead.updated_at} action={saveDeal} className="card space-y-4 p-4">
        {rev}
        <h2 className="font-bold">期限・金額・書類（お客様の画面に出ます）</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="font-bold">引渡し日<input type="date" name="handover_on" defaultValue={d.handover_on ?? ''} className="input mt-1" /></label>
          <label className="font-bold">書類の期限<input type="date" name="docs_due" defaultValue={d.docs_due ?? ''} className="input mt-1" /></label>
          <label className="font-bold">お支払いの期限<input type="date" name="pay_due" defaultValue={d.pay_due ?? ''} className="input mt-1" /></label>
          <label className="font-bold sm:col-span-3">引渡しの場所・時間<input name="handover_place" maxLength={120} defaultValue={d.handover_place ?? ''} className="input mt-1" /></label>
          <label className="font-bold">売買代金（円）<input name="price" inputMode="numeric" defaultValue={d.price ?? ''} className="input mt-1" /></label>
          <label className="font-bold">手付金（円）<input name="deposit" inputMode="numeric" defaultValue={d.deposit ?? ''} className="input mt-1" /></label>
          <label className="font-bold">調整額（円・減額は −）<input name="adjust" defaultValue={d.adjust ?? ''} className="input mt-1" /></label>
          <label className="font-bold sm:col-span-3">調整額の理由<input name="adjust_note" maxLength={120} defaultValue={d.adjust_note ?? ''} className="input mt-1" /></label>
        </div>
        {contract && contract.status !== 'draft' && <p className="text-xs text-slate-500">電子契約を送付済みのため、売買代金と手付金は契約書の金額を表示します。</p>}
        <fieldset className="space-y-2">
          <legend className="font-bold">必要書類</legend>
          <label className="block">車の種類<select name="car_type" defaultValue={view.carType} className="input mt-1 sm:w-48"><option value="normal">普通車</option><option value="kei">軽自動車</option></select></label>
          <div className="grid gap-2 sm:grid-cols-2">
            {view.docs.map((x) => <label key={x.key} className="flex items-center justify-between gap-2">{x.label}<select name={`doc_${x.key}`} defaultValue={x.state} className="input w-36">{(Object.keys(DOC_STATE_LABEL) as DocState[]).map((s) => <option key={s} value={s}>{DOC_STATE_LABEL[s]}</option>)}</select></label>)}
          </div>
          <p className="text-xs text-slate-500">車の種類を変えたときは、保存すると書類の一覧が切り替わります。</p>
        </fieldset>
        <label className="block font-bold">お客様へのご連絡（画面に出ます）<textarea name="note" maxLength={500} rows={3} defaultValue={d.note ?? ''} className="input mt-1" /></label>
        <PendingSubmitButton className="btn-primary" pendingText="保存しています…">保存する</PendingSubmitButton>
      </form>

      <section className="card space-y-3 p-4">
        <h2 className="font-bold">自動メール（ステップメール）</h2>
        <p>{out ? `お客様が配信停止（${fmt(out)}）` : followupsStopped(lead) ? '担当者が停止中' : '有効'}{lead.email_norm ? '' : '・メールアドレスがないため送りません'}　<Link href="/admin/step-mail" className="underline">送信の予定と履歴</Link></p>
        <div className="flex flex-wrap gap-2">
          <form action={setDealMail}><input type="hidden" name="id" value={lead.id} /><input type="hidden" name="op" value={followupsStopped(lead) ? 'resume' : 'stop'} /><PendingSubmitButton className="btn-outline">{followupsStopped(lead) ? '自動メールを再開' : '自動メールを止める'}</PendingSubmitButton></form>
          {!out && <form action={setDealMail}><input type="hidden" name="id" value={lead.id} /><input type="hidden" name="op" value="optout" /><PendingSubmitButton className="btn-outline">お客様の希望で配信停止にする</PendingSubmitButton></form>}
        </div>
        {mails.length > 0 && <ul className="divide-y">{mails.map((j) => <li key={j.id} className="flex flex-wrap items-center gap-2 py-2"><span className={`rounded px-2 py-0.5 text-xs ${JOB_CLS[j.status]}`}>{JOB_LABEL[j.status]}</span>{DEAL_STAGE_LABEL[j.payload.stage as 'quote'] ?? ''}・{stepLabel(String(j.payload.stage), String(j.payload.step))}<span className="text-xs text-slate-500">{fmt(j.sent_at ?? j.next_attempt_at)}</span>{j.last_error && <span className="w-full text-xs text-slate-600">{jobNote(j)}</span>}</li>)}</ul>}
      </section>

      <h2 className="pt-2 text-lg font-bold">お客様に見えている内容</h2>
      <DealPanel view={view} audience="admin" />
    </div>
  );
}
