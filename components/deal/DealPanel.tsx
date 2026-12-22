import Link from 'next/link';
import { AlertTriangle, CalendarClock, Check, CircleDashed, FileText, Hourglass, Phone } from 'lucide-react';
import { DEAL_LINE_URL, DEAL_STAGES, DEAL_STAGE_LABEL, DEAL_TEL, DOC_STATE_LABEL, isContactHref, stageRank, type CheckItem, type DealView, type Due } from '@/lib/deal/core';

const yen = (n: number) => `${n < 0 ? '−' : ''}${Math.abs(Math.round(n)).toLocaleString('ja-JP')}円`;
const DUE_CLS: Record<Due['state'], string> = {
  over: 'border-red-300 bg-red-50 text-red-800', today: 'border-red-300 bg-red-50 text-red-800', soon: 'border-amber-300 bg-amber-50 text-amber-900', ok: 'border-slate-200 bg-white text-slate-700',
};
const DUE_TAG: Record<Due['state'], string> = { over: '期限切れ', today: '本日', soon: 'まもなく', ok: '' };
const DOC_CLS = { ok: 'bg-emerald-50 text-emerald-700', ng: 'bg-red-50 text-red-700', na: 'bg-slate-100 text-slate-500', todo: 'bg-amber-50 text-amber-800' } as const;

/** 進み具合（査定 → 提示 → 契約 → 引渡し → 支払い → 完了） */
export function DealSteps({ stage }: { stage: DealView['stage'] }) {
  if (stage === 'lost') return <p className="rounded-xl bg-slate-100 p-3 text-sm font-bold text-slate-600">今回は見送りとなりました。</p>;
  const now = stageRank(stage);
  return (
    <ol className="grid grid-cols-6" aria-label="進み具合" data-part="deal-steps">
      {DEAL_STAGES.map((s, i) => {
        const done = i < now || stage === 'done';
        const cur = i === now && stage !== 'done';
        return (
          <li key={s} aria-current={cur ? 'step' : undefined} className="relative flex flex-col items-center gap-1 text-center">
            {i > 0 && <span aria-hidden className={`absolute right-1/2 top-4 h-0.5 w-full ${i <= now ? 'bg-accent-500' : 'bg-slate-200'}`} />}
            <span className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-sm font-black ${done ? 'bg-accent-500 text-white' : cur ? 'bg-navy-700 text-white ring-4 ring-navy-100' : 'border-2 border-slate-200 bg-white text-slate-500'}`}>
              {done ? <Check className="h-4 w-4" aria-hidden /> : i + 1}
            </span>
            <span className={`text-[11px] font-bold sm:text-sm ${cur ? 'text-navy-800' : done ? 'text-accent-600' : 'text-slate-500'}`}>{DEAL_STAGE_LABEL[s]}<span className="sr-only">{done ? '（済み）' : cur ? '（いまここ）' : ''}</span></span>
          </li>
        );
      })}
    </ol>
  );
}

function CheckRow({ item, links }: { item: CheckItem; links: boolean }) {
  const Icon = item.state === 'done' ? Check : item.state === 'wait' ? Hourglass : CircleDashed;
  return (
    <li className="flex items-start gap-2.5 py-1.5">
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${item.state === 'done' ? 'text-emerald-600' : item.state === 'wait' ? 'text-slate-400' : 'text-amber-600'}`} aria-hidden />
      <span className={`text-sm ${item.state === 'done' ? 'text-slate-500' : 'font-bold text-slate-800'}`}>
        {item.href && item.state !== 'done' && links ? <a href={item.href} className="underline">{item.label}</a> : item.label}
        <span className="ml-1.5 text-xs font-normal text-slate-500">{item.state === 'done' ? '済み' : item.state === 'wait' ? 'お待ちください' : '未完了'}</span>
      </span>
    </li>
  );
}

/**
 * 契約・引渡し・支払いの専用画面の中身（お客様・本部・見本で共通）。
 * audience="admin" のときは、お客様の手続きへのリンク（契約の同意・本人確認）を出さない。
 */
export function DealPanel({ view: v, audience, via }: { view: DealView; audience: 'customer' | 'admin' | 'sample'; via?: 'login' | 'link' }) {
  const customer = audience !== 'admin';
  const a = v.action;
  const contact = isContactHref(a.href);
  const needLogin = via === 'link' && !!a.href && /^\/(contracts|dashboard)\//.test(a.href);
  const urgent = v.dues.filter((d) => d.state !== 'ok');
  return (
    <div className="space-y-4" data-part="deal-panel" data-stage={v.stage}>
      <section className="card space-y-5 p-4 sm:p-6">
        <div>
          <p className="text-lg font-black text-navy-800">{v.car}</p>
          {v.caseId && <p className="text-xs text-slate-500">受付番号 {v.caseId}</p>}
        </div>
        <DealSteps stage={v.stage} />
      </section>

      <section className={`rounded-[18px] border-2 p-4 sm:p-6 ${a.who === 'customer' ? 'border-gold-500 bg-gold-50' : 'border-slate-200 bg-white'}`} data-part="deal-action" data-who={a.who}>
        <p className="text-xs font-bold text-slate-600">{a.who === 'customer' ? (customer ? '次にやること' : '次にやること（お客様）') : a.who === 'buymo' ? (customer ? 'いまはお待ちください' : '次にやること（BUYMO）') : 'お手続きの状況'}</p>
        <h2 className="mt-1 text-xl font-black text-navy-800">{a.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-700">{a.detail}</p>
        {customer && a.href && a.cta && (contact
          ? <a href={DEAL_LINE_URL} target="_blank" rel="noreferrer" className="btn-primary mt-4 w-full sm:w-auto">{a.cta}</a>
          : <a href={audience === 'sample' && !a.href.startsWith('#') ? '/status' : a.href} className="btn-primary mt-4 w-full sm:w-auto">{a.cta}</a>)}
        {customer && needLogin && <p className="mt-2 text-xs leading-relaxed text-slate-600">{a.href!.startsWith('/contracts/') ? '契約書は、契約書のご案内メールにあるリンクから開くか、同じメールアドレスの会員でログインして開きます。' : 'この手続きには、会員のログインが必要です。会員でない方は、担当者が方法をご案内します。'}</p>}
      </section>

      {v.note && <section className="card border-l-4 border-l-navy-500 p-4 text-sm"><h2 className="font-bold text-navy-800">担当者からのご連絡</h2><p className="mt-1 whitespace-pre-wrap leading-relaxed">{v.note}</p></section>}

      {(v.dues.length > 0 || v.payDueText || v.handoverText) && (
        <section className="card space-y-3 p-4 sm:p-6" data-part="deal-dues">
          <h2 className="flex items-center gap-2 font-bold text-navy-800"><CalendarClock className="h-5 w-5 text-accent-600" aria-hidden />期限・日程</h2>
          {urgent.length > 0 && <p className="sr-only">期限が近い、または過ぎているものがあります。</p>}
          <ul className="space-y-2">
            {v.dues.map((d) => (
              <li key={d.label} data-due={d.state} className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-3 py-2.5 text-sm ${DUE_CLS[d.state]}`}>
                {DUE_TAG[d.state] && <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs font-black"><AlertTriangle className="h-3.5 w-3.5" aria-hidden />{DUE_TAG[d.state]}</span>}
                <span className="font-bold">{d.label}</span><span>{d.text}</span><span className="text-xs">{d.note}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-1 text-sm">
            {v.handoverText && <div><dt className="inline font-bold">引渡し：</dt><dd className="inline">{v.handoverText}</dd></div>}
            {v.payDueText && <div><dt className="inline font-bold">お支払いの期限（契約書）：</dt><dd className="inline">{v.payDueText}</dd></div>}
          </dl>
        </section>
      )}

      {v.amounts.length > 0 && (
        <section className="card p-4 sm:p-6" data-part="deal-amounts">
          <h2 className="font-bold text-navy-800">金額</h2>
          <dl className="mt-2 divide-y text-sm">
            {v.amounts.map((m) => (
              <div key={m.label} className="flex items-baseline justify-between gap-3 py-2">
                <dt className={m.kind === 'total' ? 'font-bold' : 'text-slate-600'}>{m.label}{m.note && <span className="ml-1 text-xs text-slate-500">（{m.note}）</span>}</dt>
                <dd className={`whitespace-nowrap ${m.kind === 'total' ? 'text-xl font-black text-navy-800' : 'font-bold'}`}>{yen(m.value)}</dd>
              </div>
            ))}
          </dl>
          {v.amountNote && <p className="mt-2 text-xs text-slate-500">{v.amountNote}</p>}
        </section>
      )}

      {!v.listing && stageRank(v.stage) >= 2 && (
        <section className="card p-4 sm:p-6" data-part="deal-checks">
          <h2 className="font-bold text-navy-800">チェックリスト</h2>
          <div className="mt-2 grid gap-x-6 gap-y-4 md:grid-cols-3">
            {v.checks.map((g) => (
              <div key={g.stage} className={g.stage === v.stage ? 'rounded-xl bg-slate-50 p-3' : 'md:py-3'}>
                <h3 className="text-sm font-black text-slate-700">{DEAL_STAGE_LABEL[g.stage]}{g.stage === v.stage && <span className="ml-2 rounded-full bg-navy-700 px-2 py-0.5 text-[11px] text-white">いまここ</span>}</h3>
                <ul>{g.items.map((i) => <CheckRow key={i.label} item={i} links={audience === 'customer' || !!i.href?.startsWith('#')} />)}</ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {v.showDocs && (
        <section id="docs" className="card scroll-mt-24 p-4 sm:p-6" data-part="deal-docs">
          <h2 className="flex items-center gap-2 font-bold text-navy-800"><FileText className="h-5 w-5 text-accent-600" aria-hidden />必要書類（{v.carType === 'kei' ? '軽自動車' : '普通車'}）</h2>
          <p className="mt-1 text-sm">{v.missing.length ? <b className="text-amber-800">不足・未確認の書類が{v.missing.length}点あります</b> : <b className="text-emerald-700">書類はすべてそろっています</b>}</p>
          <ul className="mt-2 divide-y text-sm">
            {v.docs.map((d) => (
              <li key={d.key} className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1"><b>{d.label}</b>{d.hint && <span className="ml-1 text-xs text-slate-500">（{d.hint}）</span>}{d.href && d.state !== 'ok' && d.state !== 'na' && <> <a href={d.href} target="_blank" rel="noreferrer" className="whitespace-nowrap text-xs font-bold text-accent-600 underline">用紙（PDF）</a></>}</span>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${DOC_CLS[d.state]}`}>{DOC_STATE_LABEL[d.state]}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">「未確認」は、担当者がまだ書類を確認していないものです。住所や氏名が車検証と違う場合は、追加の書類が必要です。<Link href="/documents/necessary" className="font-bold underline">書類のくわしい案内</Link>{v.carTypeGuessed && '　普通車と軽自動車では書類が異なります。'}</p>
        </section>
      )}

      {customer && (
        <section className="card space-y-3 p-4 text-sm sm:p-6" data-part="deal-links">
          <h2 className="font-bold text-navy-800">関連するページ</h2>
          <div className="flex flex-wrap gap-2">
            {v.contract && <a href={audience === 'sample' ? '/status' : `/contracts/${v.contract.id}`} className="btn-outline">契約書</a>}
            <Link href="/dashboard/kyc" className="btn-outline">本人確認</Link>
            <Link href={`/status${v.caseId && audience === 'customer' ? `?no=${encodeURIComponent(v.caseId)}` : ''}`} className="btn-outline">申込状況</Link>
          </div>
          <p className="flex items-start gap-2 border-t pt-3 text-slate-600"><Phone className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" aria-hidden /><span>困ったときは、お電話（<a className="font-bold" href="tel:+815017215674">{DEAL_TEL}</a>・24時間受付）か <a className="font-bold underline" href={DEAL_LINE_URL}>LINE</a> でご連絡ください。</span></p>
        </section>
      )}
    </div>
  );
}
