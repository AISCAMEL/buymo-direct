import Link from 'next/link';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { OpsFrame, OPS, StatusTag } from '@/components/OpsMock';
import { Pill } from '@/components/ops/RoleMyPage';
import {
  BILLABLE_LABEL, CHARGE_LABEL, CHARGE_RULES, CHAT_RULES, PLANS, SV_DUTIES, SV_GUARDS, SV_KIND_LABEL, SWITCH_STEPS, TIER_ACCESS, TIER_LABEL,
  C_FLOW, C_POLICY, PLAN_STATUS_LABEL, activeCharges, chatCharge, type ChatEvent,
} from '@/lib/ops/partner-model';

export const dynamic = 'force-static';
export const metadata = { title: '事業者の区分と課金の見直し（モック）｜BUYMO', robots: { index: false, follow: false } };

const CHAT_CASES: { label: string; e: ChatEvent }[] = [
  { label: '掲載店：新しいお客様から最初のチャット（同意済み）', e: { from: 'customer', handledBy: 'shop', tier: 'listing', firstContact: true, valid: true, consented: true, monthCount: 3, monthCap: 20 } },
  { label: '掲載店：同じお客様との2通目以降', e: { from: 'customer', handledBy: 'shop', tier: 'listing', firstContact: false, valid: true, consented: true, monthCount: 3, monthCap: 20 } },
  { label: '掲載店：30日以内の重複', e: { from: 'customer', handledBy: 'shop', tier: 'listing', firstContact: true, valid: false, consented: true, monthCount: 3, monthCap: 20 } },
  { label: '掲載店：今月の上限に達した後', e: { from: 'customer', handledBy: 'shop', tier: 'listing', firstContact: true, valid: true, consented: true, monthCount: 20, monthCap: 20 } },
  { label: '掲載店：料金表に未同意', e: { from: 'customer', handledBy: 'shop', tier: 'listing', firstContact: true, valid: true, consented: false, monthCount: 0, monthCap: null } },
  { label: '無料登録（審査中）', e: { from: 'customer', handledBy: 'shop', tier: 'registered', firstContact: true, valid: true, consented: false, monthCount: 0, monthCap: null } },
  { label: '加盟店：自店で受けたチャット', e: { from: 'customer', handledBy: 'shop', tier: 'franchise', firstContact: true, valid: true, consented: true, monthCount: 0, monthCap: null } },
  { label: '加盟店：担当者が一次対応→加盟店が受付', e: { from: 'customer', handledBy: 'buymo_staff', tier: 'franchise', firstContact: true, valid: true, consented: true, monthCount: 0, monthCap: null, accepted: true } },
  { label: '加盟店：担当者が一次対応→受付しなかった', e: { from: 'customer', handledBy: 'buymo_staff', tier: 'franchise', firstContact: true, valid: true, consented: true, monthCount: 0, monthCap: null, accepted: false } },
];

const H2 = 'h-accent text-lg font-black text-navy-800';

const STARTS = {
  none: { word: '料金なし', tag: 'bg-slate-100 text-slate-700', card: '' },
  consent: { word: '同意（料金はまだ）', tag: 'bg-mustard-50 text-mustard-ink border border-mustard-500', card: 'border-mustard-500' },
  variable: { word: '成果課金が始まる', tag: 'bg-navy-700 text-white', card: 'ring-2 ring-navy-500' },
  fixed: { word: '固定費が初めて発生', tag: 'bg-coral-600 text-white', card: 'ring-2 ring-coral-500' },
  switch: { word: '料金の切り替え', tag: 'bg-leaf-50 text-leaf-700 border border-leaf-500', card: '' },
} as const;

export default function PartnersPage() {
  return (
    <OpsFrame current={`${OPS}/partners`} title="事業者の区分と課金（確定方針：C 段階型）" lead="無料登録 → 審査 → 料金表に電子契約で同意 → 掲載店として問い合わせごとの成果課金 → 加盟店に切り替えた時点で初めて固定費。段階と料金が始まるタイミングは確定、金額はすべて未確定のため表示しません。">
      {/* 確定方針：段階と料金が始まるタイミング */}
      <section className="flex flex-col gap-3" data-c-flow>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className={H2}>確定方針：C 段階型の流れ</h2>
          <Pill tone="done">確定 {C_POLICY.decidedAt}</Pill>
        </div>
        <p className="text-sm text-slate-600">番号の順に進みます。色の帯は、その段階で料金がどうなるかを示します（金額は未確定のため表示しません）。</p>
        <ol className="flex flex-col items-stretch gap-1 lg:flex-row lg:gap-0">
          {C_FLOW.map((st, i) => (
            <li key={st.n} className="flex flex-col items-stretch lg:min-w-0 lg:flex-1 lg:flex-row lg:items-center" data-step={st.n} data-starts={st.starts}>
              <div className={`card flex flex-1 flex-col gap-1 p-3 ${STARTS[st.starts].card}`}>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-700 text-sm font-black text-white" aria-hidden>{st.n}</span>
                  <p className="min-w-0 text-sm font-black leading-snug text-navy-800">{st.label}</p>
                </div>
                <p className="text-[11px] text-slate-500">{st.who}</p>
                <span className={`w-fit rounded px-1.5 py-0.5 text-[11px] font-black ${STARTS[st.starts].tag}`}>{STARTS[st.starts].word}</span>
                <p className="text-xs leading-snug text-slate-700">{st.charge}</p>
              </div>
              {i < C_FLOW.length - 1 && (
                <span className="flex justify-center py-0.5 text-slate-400 lg:px-0.5 lg:py-0" aria-hidden>
                  <ArrowDown className="h-4 w-4 lg:hidden" /><ArrowRight className="hidden h-4 w-4 lg:block" />
                </span>
              )}
            </li>
          ))}
        </ol>
        <ul className="flex flex-wrap gap-2 text-xs" aria-label="色の意味">
          {(['none', 'consent', 'variable', 'fixed', 'switch'] as const).map((k) => <li key={k} className={`rounded px-2 py-0.5 font-bold ${STARTS[k].tag}`}>{STARTS[k].word}</li>)}
        </ul>
        <p className="text-xs text-slate-500">{C_POLICY.amounts}。<Link href="/mock/legal/11-partner-model" className="font-bold text-navy-700 underline">文書11（条文案つき）</Link></p>
      </section>

      {/* 比較 */}
      <section className="flex flex-col gap-3">
        <h2 className={H2}>比較の記録（C を採用・A と B は不採用）</h2>
        <div className="grid gap-3 lg:grid-cols-3">
          {PLANS.map((p) => (
            <article key={p.key} className={`card flex flex-col gap-2 p-4 ${p.status === 'adopted' ? 'ring-2 ring-leaf-500' : 'bg-slate-50 opacity-80'}`} data-plan={p.key} data-status={p.status}>
              <div className="flex items-center gap-2"><span className="text-xl font-black text-navy-800">{p.key}</span><Pill tone={p.status === 'adopted' ? 'done' : 'wait'}>{PLAN_STATUS_LABEL[p.status]}</Pill></div>
              {p.whyNot && <p className="text-xs font-bold text-slate-600">不採用の理由：{p.whyNot}</p>}
              <p className="font-black text-slate-800">{p.name}</p>
              <dl className="flex flex-col gap-1 text-sm">
                <div><dt className="text-xs font-bold text-slate-500">固定費</dt><dd>{p.fixed}</dd></div>
                <div><dt className="text-xs font-bold text-slate-500">変動費</dt><dd>{p.variable}</dd></div>
              </dl>
              <p className="text-xs font-black text-leaf-700">メリット</p>
              <ul className="list-disc pl-5 text-sm text-slate-700">{p.pros.map((x) => <li key={x}>{x}</li>)}</ul>
              <p className="text-xs font-black text-coral-700">デメリット</p>
              <ul className="list-disc pl-5 text-sm text-slate-700">{p.cons.map((x) => <li key={x}>{x}</li>)}</ul>
              <p className="text-xs font-black text-slate-500">回収方法</p>
              <p className="text-sm text-slate-700">{p.recover}</p>
            </article>
          ))}
        </div>
      </section>

      {/* 区分の違い */}
      <section className="flex flex-col gap-3">
        <h2 className={H2}>切替前後の違い（権限・表示・配分・優先表示）</h2>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="px-3 py-2">項目</th><th className="px-3 py-2">{TIER_LABEL.registered}</th><th className="px-3 py-2">{TIER_LABEL.listing}</th><th className="px-3 py-2">{TIER_LABEL.franchise}</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {TIER_ACCESS.map((r) => <tr key={r.item}><th scope="row" className="px-3 py-2 font-bold text-navy-800">{r.item}</th><td className="px-3 py-2">{r.registered}</td><td className="px-3 py-2">{r.listing}</td><td className="px-3 py-2">{r.franchise}</td></tr>)}
            </tbody>
          </table>
        </div>
      </section>

      {/* 切替の流れ */}
      <section className="flex flex-col gap-3">
        <h2 className={H2}>加盟店への切替と、料金が動くタイミング</h2>
        <ol className="flex flex-col gap-2">
          {SWITCH_STEPS.map((st, i) => (
            <li key={st.key} className="card flex flex-col gap-1 p-3 sm:flex-row sm:items-start sm:gap-3" data-switch={st.key}>
              <span className="w-fit rounded-full bg-navy-700 px-2 py-0.5 text-xs font-black text-white">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="font-black text-navy-800">{st.label}<span className="ml-2 text-xs font-bold text-slate-500">{st.who}</span></p>
                <p className="text-sm text-slate-600">{st.note}</p>
              </div>
              <div className="flex flex-wrap gap-1">{activeCharges(st.key).map((k) => <Pill key={k} tone={k === 'inquiry' ? 'info' : 'todo'}>{CHARGE_LABEL[k]}</Pill>)}</div>
            </li>
          ))}
        </ol>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="px-3 py-2">料金</th><th className="px-3 py-2">発生するとき</th><th className="px-3 py-2">時期</th><th className="px-3 py-2">設けるか・額</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {CHARGE_RULES.map((r) => <tr key={r.kind}><th scope="row" className="px-3 py-2 font-bold text-navy-800">{CHARGE_LABEL[r.kind]}</th><td className="px-3 py-2">{r.when}{r.note && <span className="block text-xs text-slate-500">{r.note}</span>}</td><td className="px-3 py-2"><StatusTag s={r.timing} /></td><td className="px-3 py-2"><StatusTag s={r.status} /></td></tr>)}
            </tbody>
          </table>
        </div>
      </section>

      {/* チャット課金 */}
      <section className="flex flex-col gap-3">
        <h2 className={H2}>チャット課金：誰に・いつ</h2>
        <ul className="list-disc pl-5 text-sm leading-relaxed text-slate-700">{CHAT_RULES.map((x) => <li key={x}>{x}</li>)}</ul>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[600px] text-left text-sm" data-chat-cases>
            <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="px-3 py-2">場面</th><th className="px-3 py-2">課金</th><th className="px-3 py-2">理由</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {CHAT_CASES.map(({ label, e }) => {
                const r = chatCharge(e);
                return <tr key={label}><th scope="row" className="px-3 py-2 font-bold text-slate-800">{label}</th><td className="px-3 py-2">{r.charge ? <Pill tone="todo">{r.who === 'shop' ? '掲載店に課金' : '加盟店に課金'}</Pill> : <Pill tone="done">課金なし</Pill>}</td><td className="px-3 py-2 text-slate-600">{r.reason}</td></tr>;
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* SV */}
      <section className="flex flex-col gap-3">
        <h2 className={H2}>本部直結・SV型</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {Object.values(SV_KIND_LABEL).map((t) => <p key={t} className="card p-3 text-sm font-bold text-navy-800">{t}</p>)}
        </div>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="px-3 py-2">業務</th><th className="px-3 py-2">課金の扱い</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {SV_DUTIES.map((d) => <tr key={d.duty}><th scope="row" className="px-3 py-2 font-bold text-slate-800">{d.duty}</th><td className="px-3 py-2">{BILLABLE_LABEL[d.billable]}{d.note && <span className="block text-xs text-slate-500">{d.note}</span>}</td></tr>)}
            </tbody>
          </table>
        </div>
        <p className="text-xs font-black text-slate-500">SVを受託する加盟店に守ってもらうこと</p>
        <ul className="list-disc pl-5 text-sm text-slate-700">{SV_GUARDS.map((g) => <li key={g}>{g}</li>)}</ul>
      </section>

      {/* マイページ */}
      <section className="flex flex-wrap gap-2 text-sm">
        <span className="font-black text-navy-800">マイページの見え方：</span>
        {[['registered', '無料登録店'], ['listing', '掲載店'], ['franchise', '加盟店'], ['sv', 'SV'], ['hq', '本部']].map(([k, t]) => (
          <Link key={k} href={`${OPS}/roles/${k}`} className="rounded-full border border-slate-300 bg-white px-3 py-1 font-bold text-navy-700 hover:bg-slate-50">{t}</Link>
        ))}
      </section>
    </OpsFrame>
  );
}
