'use client';

import { Fragment, useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { adminLeadStep } from '@/app/admin/leads/actions';
import {
  LOST_REASONS, METHOD_OPTIONS, PIPELINE_STAGES, REVIEW_CHECKS, REVIEW_DOCS, REVIEW_REQUIRED, SIDE_LABEL, TEMP_OPTIONS, VIA_OPTIONS,
  canResumeCampaign, fmtJst, fmtJstDay, nextActionOf, stageIndex, stageTitle, stayOf, toJstLocal,
  type FormKind, type Op, type OpInput, type PipelineLead, type TemplateKey, type Track,
} from '@/lib/lead-pipeline';
import Link from 'next/link';
import { fillTemplate } from '@/lib/lead-templates';

export type CardLead = PipelineLead & {
  name: string | null;
  email: string | null;
  phone: string | null;
  message: string | null;
  sourceLabel: string;
  wishLabel: string;
  track: Track;
  campaignText: string;
};

const STAY_CLS = { ok: 'bg-emerald-50 text-emerald-700', mid: 'bg-amber-50 text-amber-700', bad: 'bg-red-50 text-red-700' };
const STAFF_KEY = 'buymo-admin-lead-staff';

export function LeadPipelineCard({ lead, now }: { lead: CardLead; now: number }) {
  const router = useRouter();
  const [form, setForm] = useState<FormKind | null>(null);
  const [error, setError] = useState('');
  const [tpl, setTpl] = useState<TemplateKey | null>(null);
  const [pending, start] = useTransition();

  const next = nextActionOf(lead, now);
  const stay = stayOf(lead, now);
  const i = stageIndex(lead.stage);
  const started = lead.stage === 'training' && !!lead.records.training?.start;
  const title = lead.side_state
    ? SIDE_LABEL[lead.side_state]
    : stageTitle(lead.stage) +
      (lead.stage === 'schedule' ? (lead.records.fix?.at ? '（確定済み）' : '（返事待ち）') : '') +
      (lead.stage === 'docs' && lead.records.docs ? '済み' : '') +
      (lead.stage === 'docs' && lead.records.migrated && !lead.records.docs ? '（移行前の「連絡済み」）' : '');

  function run(op: Op, input: OpInput = {}) {
    setError('');
    if (op === 'issue' && !window.confirm(`${lead.name || 'この申込'} を加盟店として発行します（承認済みの加盟店を作成し、本人のアカウントを加盟店にして、承認のお知らせを送ります）。よろしいですか？`)) return;
    start(async () => {
      const res = await adminLeadStep(lead.id, op, input);
      if (!res.ok) { setError(res.error ?? '保存できませんでした。'); return; }
      setForm(null);
      router.refresh();
    });
  }
  function submit(e: React.FormEvent<HTMLFormElement>, op: Op) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const input: OpInput = {};
    for (const k of new Set(fd.keys())) {
      const v = fd.getAll(k).map(String);
      input[k] = v.length > 1 || k === 'checks' ? v : v[0];
    }
    run(op, input);
  }
  const click = (b: { form?: FormKind; op?: Op }) => { setError(''); if (b.form) setForm(b.form); else if (b.op) run(b.op); };

  return (
    <li className="card grid gap-4 p-4 md:grid-cols-[minmax(0,1fr)_340px]" data-lead={lead.id} data-stage={lead.side_state ?? lead.stage}>
      {/* 左：申込の内容・進み具合・記録 */}
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 font-bold">
          {lead.name ?? '—'}
          <span className="badge bg-blue-100 text-blue-700">{lead.wishLabel}</span>
          {!lead.user_id && <span className="badge bg-slate-100 text-slate-500">会員登録なし</span>}
        </p>
        <p className="mt-0.5 text-xs text-slate-500">申込 {fmtJst(lead.created_at)}・流入元：{lead.sourceLabel}</p>
        <p className="mt-1 text-sm text-slate-600">{lead.email}{lead.phone ? ` ／ ${lead.phone}` : ''}</p>
        {lead.message && <p className="mt-1 whitespace-pre-line text-sm text-slate-500">{lead.message}</p>}

        <div className="mt-3 flex gap-1" aria-hidden="true">
          {PIPELINE_STAGES.map((s, j) => (
            <span key={s.key} className={`h-1.5 flex-1 rounded ${started || j < i ? 'bg-navy-600' : !lead.side_state && j === i ? 'bg-amber-400' : 'bg-slate-200'}`} />
          ))}
        </div>
        <div className="mt-0.5 flex gap-1 text-[10px] text-slate-400">
          {PIPELINE_STAGES.map((s, j) => (
            <span key={s.key} className={`flex-1 text-center ${!lead.side_state && j === i ? 'font-bold text-amber-700' : ''}`}>{s.short}</span>
          ))}
        </div>

        <ul className="mt-2 space-y-0.5 border-t border-dashed border-slate-200 pt-2 text-xs text-slate-600" data-part="history">
          {[...(lead.records.log ?? [])].reverse().slice(0, 6).map((h, n) => (
            <li key={n}><time className="mr-2 text-slate-400">{fmtJst(h.at)}</time>{h.t}</li>
          ))}
          <li><time className="mr-2 text-slate-400">{fmtJst(lead.created_at)}</time>申込（{lead.sourceLabel}）</li>
        </ul>

        <Records lead={lead} />

        <details className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <summary className="cursor-pointer font-bold text-slate-700">ステップメール（自動・旧ローンチ）：<span data-part="campaign">{lead.campaignText}</span></summary>
          <p className="mt-1">②へ進めたとき・連絡つかず・見送りで自動的に止まります。②以降に進んだ申込は、①に戻しても再開しません。今の status：<b>{lead.status}</b></p>
          <div className="mt-1 flex flex-wrap gap-1">
            {lead.campaign_status === 'active' && (
              <button type="button" disabled={pending} onClick={() => run('campaign_stop')} className="rounded-md border border-amber-300 px-2.5 py-1 font-bold text-amber-700 hover:bg-amber-50">ステップメールを止める</button>
            )}
            {canResumeCampaign(lead) && (
              <button type="button" disabled={pending} onClick={() => run('campaign_resume')} className="rounded-md border border-teal-300 px-2.5 py-1 font-bold text-teal-700 hover:bg-teal-50" data-part="campaign-resume">ステップメールを再開</button>
            )}
          </div>
        </details>
      </div>

      {/* 右：今の段階と次にやること */}
      <div className="border-slate-200 md:border-l md:pl-4">
        <p className="text-xs font-bold text-slate-500">今の段階</p>
        <p className={`text-xl font-black ${lead.side_state ? 'text-slate-500' : 'text-navy-700'}`} data-part="stage">{title}</p>
        {lead.side_state && (
          <p className="text-xs text-slate-500">止めた段階：{stageTitle(lead.side_prev_stage ?? lead.stage)}</p>
        )}
        <span className={`mt-1 inline-block rounded px-2 py-0.5 text-xs font-bold ${STAY_CLS[stay.level]}`} data-part="stay">{stay.text}</span>

        <div className={`mt-2 rounded-xl border-2 p-3 ${lead.side_state ? 'border-slate-200 bg-slate-50' : 'border-blue-200 bg-blue-50'}`}>
          <p className="text-[11px] font-bold text-blue-700">次にやること</p>
          <p className="text-lg font-black text-slate-900" data-part="next">{next.what}</p>
          <p className="text-xs text-slate-600">{next.why}</p>
        </div>

        {next.primary && (
          <button
            type="button"
            data-part="primary"
            disabled={pending || !!next.primary.disabled}
            title={next.primary.disabled ?? ''}
            onClick={() => click(next.primary!)}
            className="mt-2 w-full rounded-lg bg-navy-600 px-3 py-2.5 text-sm font-black text-white hover:bg-navy-700 disabled:opacity-40"
          >
            {next.primary.label}
          </button>
        )}

        <div className="mt-2 flex flex-wrap gap-1">
          {next.extra.map((x) => (
            <button key={x.label} type="button" disabled={pending || x.disabled} onClick={() => click(x)} data-op={x.op ?? x.form}
              className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40">{x.label}</button>
          ))}
          {!lead.side_state && lead.stage === 'contract' && (
            <Link href={`/admin/contracts/new?type=${lead.track === 'listing' ? 'listing_shop' : 'franchise'}&from=dealer_leads:${lead.id}`} data-part="make-contract"
              className="rounded-md border border-navy-300 px-2.5 py-1 text-xs font-bold text-navy-700 hover:bg-slate-50">電子契約書を作る</Link>
          )}
          {next.templates.map((t) => (
            <button key={t} type="button" onClick={() => setTpl(t)} data-tpl={t}
              className="rounded-md border border-teal-300 px-2.5 py-1 text-xs font-bold text-teal-700 hover:bg-teal-50">文面：{fillTemplate(t, { name: lead.name, track: lead.track, records: lead.records }).name}</button>
          ))}
        </div>

        <div className="mt-1 flex flex-wrap gap-1">
          {lead.side_state ? (
            <>
              <button type="button" disabled={pending} onClick={() => run('resume')} data-op="resume"
                className="rounded-md border border-emerald-300 px-2.5 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-50">{lead.side_state === 'unreachable' ? 'つながった → 再開' : '再開する'}</button>
              {lead.side_state === 'unreachable' && (
                <button type="button" disabled={pending} onClick={() => click({ form: 'lost' })} data-op="lost" className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-50">見送りにする</button>
              )}
            </>
          ) : !started ? (
            <>
              <button type="button" disabled={pending} onClick={() => click({ form: 'unreachable' })} data-op="unreachable" className="rounded-md border border-amber-300 px-2.5 py-1 text-xs font-bold text-amber-700 hover:bg-amber-50">連絡つかず</button>
              <button type="button" disabled={pending} onClick={() => click({ form: 'lost' })} data-op="lost" className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-50">見送り</button>
              {i > 0 && !(lead.stage === 'training' && (lead.records.issue || lead.status === 'converted')) && (
                <button type="button" disabled={pending} onClick={() => run('back')} data-op="back" className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-50">1つ前に戻す</button>
              )}
            </>
          ) : null}
        </div>

        {form && <RecordForm kind={form} lead={lead} now={now} pending={pending} onCancel={() => { setForm(null); setError(''); }} onSubmit={submit} />}
        {error && <p className="mt-2 rounded bg-red-50 px-2 py-1 text-xs font-bold text-red-700" data-part="error" role="alert">{error}</p>}
      </div>

      {tpl && <TemplateModal lead={lead} k={tpl} onClose={() => setTpl(null)} />}
    </li>
  );
}

const FORM_OP: Record<FormKind, Op> = {
  docs: 'docs', cand: 'cand', fix: 'fix', memo: 'memo', review: 'review', contract_sent: 'contract_sent', contract_signed: 'contract_signed',
  training_date: 'training_date', start: 'start', lost: 'lost', unreachable: 'unreachable',
};
const FORM_TITLE: Record<FormKind, string> = {
  docs: '②資料送付の記録', cand: '③候補日を送った記録', fix: '③確定日時の記録', memo: '④面談メモ', review: '⑤審査・条件確認',
  contract_sent: '⑥契約書を送った記録', contract_signed: '⑥締結の確認', training_date: '⑧研修日', start: '⑧開始日', lost: '見送りにする', unreachable: '連絡つかずにする',
};
const input = 'w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm font-normal';
const lbl = 'grid gap-0.5 text-xs font-bold text-slate-700';

function Sel({ name, opts, value }: { name: string; opts: readonly string[]; value?: string }) {
  return <select name={name} defaultValue={value ?? opts[0]} className={input}>{opts.map((o) => <option key={o}>{o}</option>)}</select>;
}

function RecordForm({ kind, lead, now, pending, onCancel, onSubmit }: {
  kind: FormKind; lead: CardLead; now: number; pending: boolean; onCancel: () => void; onSubmit: (e: React.FormEvent<HTMLFormElement>, op: Op) => void;
}) {
  const nowLocal = toJstLocal(now);
  const cands = lead.records.cand?.list ?? [];
  const dt = (name: string, v?: string, required = true) => <input type="datetime-local" name={name} defaultValue={v ?? ''} required={required} className={input} />;
  return (
    <form onSubmit={(e) => onSubmit(e, FORM_OP[kind])} className="mt-2 grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3" data-form={kind}>
      <b className="text-sm">{FORM_TITLE[kind]}</b>
      {kind === 'docs' && (<>
        <label className={lbl}>送った日時{dt('at', nowLocal)}</label>
        <label className={lbl}>経路<Sel name="via" opts={VIA_OPTIONS} /></label>
        <label className={lbl}>送った資料<input name="what" defaultValue={lead.track === 'franchise' ? 'バイモFC 事業資料（PDF）' : '事業資料（PDF）'} className={input} /></label>
      </>)}
      {kind === 'cand' && (<>
        {[0, 1, 2].map((n) => <label key={n} className={lbl}>候補{n + 1}{dt(`c${n + 1}`, cands[n] ? toJstLocal(cands[n]) : '', n === 0)}</label>)}
        <label className={lbl}>経路<Sel name="via" opts={VIA_OPTIONS} /></label>
      </>)}
      {kind === 'fix' && (<>
        <label className={lbl}>確定日時{dt('at', cands[0] ? toJstLocal(cands[0]) : '')}</label>
        <label className={lbl}>方法<Sel name="method" opts={METHOD_OPTIONS} /></label>
        <label className={lbl}>参加URL（任意）<input name="url" type="url" placeholder="https://meet.google.com/..." className={input} /></label>
      </>)}
      {kind === 'memo' && (<>
        <label className={lbl}>面談メモ<textarea name="text" rows={4} required placeholder="兼業の有無・資金・希望エリア・不安な点・宿題など" className={input} /></label>
        <label className={lbl}>温度感<Sel name="temp" opts={TEMP_OPTIONS} value="ふつう" /></label>
      </>)}
      {kind === 'review' && (<>
        {REVIEW_CHECKS.map((c) => (
          <label key={c} className="flex items-center gap-2 text-xs"><input type="checkbox" name="checks" value={c} />{c}{REVIEW_REQUIRED.includes(c) ? '（必須）' : ''}</label>
        ))}
        {REVIEW_DOCS.map((d) => (
          <label key={d.field} className={lbl}>{d.label}が未確認の理由（チェックしない場合は必須）<input name={d.field} placeholder="例：申請中。来月上旬に確認する" className={input} /></label>
        ))}
        <label className={lbl}>活動エリア<input name="area" placeholder="例：いわき市・双葉郡" className={input} /></label>
      </>)}
      {kind === 'contract_sent' && (<>
        <label className={lbl}>送った日時{dt('at', nowLocal)}</label>
        <label className={lbl}>送り方（任意）<input name="service" placeholder="例：PDFをメールで送付" className={input} /></label>
      </>)}
      {(kind === 'contract_signed' || kind === 'start') && <label className={lbl}>{kind === 'start' ? '開始日' : '締結日'}{dt('at', nowLocal)}</label>}
      {kind === 'training_date' && <label className={lbl}>研修の初日{dt('at', '')}</label>}
      {kind === 'lost' && (<>
        <label className={lbl}>理由<Sel name="reason" opts={LOST_REASONS} /></label>
        <label className={lbl}>メモ（任意）<input name="memo" placeholder="例：来年春に再検討" className={input} /></label>
      </>)}
      {kind === 'unreachable' && (<>
        <label className={lbl}>連絡した回数<input type="number" name="tries" min={1} max={99} defaultValue={Math.max(1, lead.contact_tries || 2)} required className={input} /></label>
        <label className={lbl}>メモ（任意）<input name="memo" placeholder="例：電話2回・メール1回、反応なし" className={input} /></label>
      </>)}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="flex-1 rounded-md bg-navy-600 px-3 py-1.5 text-sm font-black text-white hover:bg-navy-700 disabled:opacity-40">{pending ? '保存中…' : '記録する'}</button>
        <button type="button" onClick={onCancel} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-600">やめる</button>
      </div>
      <p className="text-[11px] text-slate-400">記録するだけで、メール・LINE は送りません。</p>
    </form>
  );
}

function Records({ lead }: { lead: CardLead }) {
  const r = lead.records;
  const rows: [string, string][] = [];
  if (r.docs) rows.push(['②資料送付', `${fmtJst(r.docs.at)}・${r.docs.via}・${r.docs.what}`]);
  if (r.cand) rows.push(['③候補日', `${r.cand.list.map(fmtJst).join('／')}（${r.cand.via}・${fmtJst(r.cand.at)}送付）`]);
  if (r.fix) rows.push(['③確定日時', `${fmtJst(r.fix.at)}・${r.fix.method}${r.fix.url ? `・${r.fix.url}` : ''}`]);
  if (r.remind) rows.push(['③前日リマインド', fmtJst(r.remind.at)]);
  if (r.memo) rows.push(['④面談メモ', `（温度感：${r.memo.temp}）${r.memo.text}`]);
  if (r.review) rows.push(['⑤審査・条件', `${r.review.checks.join('・')}${r.review.area ? `／エリア：${r.review.area}` : ''}${(r.review.unchecked ?? []).map((u) => `／${u.label}は未確認：${u.reason}`).join('')}`]);
  if (r.contract) rows.push(['⑥契約', `送付 ${fmtJst(r.contract.sent_at)}${r.contract.service ? `（${r.contract.service}）` : ''}／締結 ${fmtJst(r.contract.signed_at)}`]);
  if (r.issue) rows.push(['⑦発行', fmtJst(r.issue.at)]);
  if (r.training) rows.push(['⑧研修・開始', `研修 ${fmtJstDay(r.training.date) || '—'}／開始 ${fmtJstDay(r.training.start) || '—'}`]);
  if (r.side && lead.side_state) rows.push([SIDE_LABEL[lead.side_state], r.side.reason]);
  if (!rows.length) return null;
  return (
    <details className="mt-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600" data-part="records">
      <summary className="cursor-pointer font-bold text-slate-700">各段階の記録（{rows.length}）</summary>
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        {rows.map(([k, v]) => (<Fragment key={k}><dt className="font-bold text-slate-500">{k}</dt><dd className="whitespace-pre-line break-words">{v}</dd></Fragment>))}
      </dl>
    </details>
  );
}

function CopyButton({ text, label, part }: { text: string; label: string; part: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  return (
    <button type="button" data-part={part}
      onClick={async () => { try { await navigator.clipboard.writeText(text); setState('copied'); } catch { setState('failed'); } setTimeout(() => setState('idle'), 2000); }}
      className="rounded-md bg-teal-700 px-3 py-1 text-xs font-bold text-white hover:bg-teal-800">
      {state === 'copied' ? 'コピーしました' : state === 'failed' ? 'コピーできません（選んでコピーしてください）' : label}
    </button>
  );
}

function TemplateModal({ lead, k, onClose }: { lead: CardLead; k: TemplateKey; onClose: () => void }) {
  const [staff, setStaff] = useState('');
  useEffect(() => { try { setStaff(localStorage.getItem(STAFF_KEY) ?? ''); } catch { /* noop */ } }, []);
  const t = fillTemplate(k, { name: lead.name, track: lead.track, records: lead.records, staff });
  const mailText = `件名：${t.mailSubject}\n\n${t.mail}`;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3" role="dialog" aria-modal="true" aria-label={`文面：${t.name}`} data-part="template-modal" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-xl bg-white" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center bg-navy-700 px-4 py-2 font-black text-white">
          文面：{t.name}（{lead.name ?? '—'} 様）
          <button type="button" onClick={onClose} className="ml-auto text-xl" aria-label="閉じる">×</button>
        </div>
        <div className="space-y-3 p-4">
          <p className="rounded bg-red-50 px-2 py-1 text-xs font-bold text-red-700">システムからは送りません。コピーして、メールやLINEから担当が送ってください。｛ ｝の項目は送る前に書き換えてください。</p>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-700">担当者名
            <input value={staff} onChange={(e) => { setStaff(e.target.value); try { localStorage.setItem(STAFF_KEY, e.target.value); } catch { /* noop */ } }} placeholder="例：吉田" className="w-40 rounded-md border border-slate-300 px-2 py-1 font-normal" />
          </label>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between"><span className="text-xs font-bold text-slate-500">メール</span><CopyButton text={mailText} label="メールの文面をコピー" part="copy-mail" /></div>
              <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 font-sans text-sm" data-part="mail">{mailText}</pre>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between"><span className="text-xs font-bold text-slate-500">LINE</span><CopyButton text={t.line} label="LINEの文面をコピー" part="copy-line" /></div>
              <pre className="whitespace-pre-wrap rounded-lg border border-green-200 bg-green-50 p-3 font-sans text-sm" data-part="line">{t.line}</pre>
            </div>
          </div>
          <p className="text-xs text-slate-500">LINE で送れるのは、相手と LINE でつながっている場合だけです（申込のデータに LINE の宛先はありません）。</p>
        </div>
      </div>
    </div>
  );
}
