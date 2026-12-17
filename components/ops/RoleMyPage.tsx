import Link from 'next/link';
import { ChevronRight, ChevronDown, MessageCircle, Phone, Bot, ArrowRightLeft, PhoneOff, CalendarClock } from 'lucide-react';
import { OPS } from '@/components/OpsMock';
import { CORE_KEYS, ROLES, ROLE_GROUP_LABEL, SECTION_LABEL, type RoleView, type SectionKey, type Tone } from '@/lib/ops/roles';
import { LINE_URL, PHONE_DISPLAY, PHONE_TEL } from '@/lib/contact';
import { aiCallFor, CALLER_ID, HANDOFF_LABEL, type AiCallPattern } from '@/lib/ops/ai-call';

const TONE: Record<Tone, string> = {
  todo: 'bg-mustard-50 text-mustard-ink border-mustard-500',
  wait: 'bg-slate-50 text-slate-700 border-slate-300',
  done: 'bg-leaf-50 text-leaf-700 border-leaf-500',
  alert: 'bg-coral-50 text-coral-700 border-coral-500',
  info: 'bg-white text-navy-700 border-navy-500',
};
const TONE_WORD: Record<Tone, string> = { todo: 'やること', wait: '待ち', done: '済み', alert: '急ぎ', info: 'お知らせ' };

export function Pill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`inline-flex w-fit shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-black ${TONE[tone]}`}>{children}</span>;
}

/** 立場の切り替え（モックだけの部品。本番ではログインした立場の画面だけが出る） */
export function RoleSwitcher({ current }: { current?: string }) {
  const groups = (['customer', 'business', 'operator'] as const).map((g) => ({ g, roles: ROLES.filter((r) => r.group === g) }));
  return (
    <nav aria-label="立場の切り替え（モック）" className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3">
      <p className="text-xs font-bold text-slate-500">見え方を切り替える（確認用。本番ではログインした立場の画面だけが出ます）</p>
      {groups.map(({ g, roles }) => (
        <div key={g} className="flex flex-wrap items-center gap-1.5">
          <span className="w-16 shrink-0 text-[11px] font-black text-slate-500">{ROLE_GROUP_LABEL[g]}</span>
          {roles.map((r) => (
            <Link key={r.key} href={`${OPS}/roles/${r.key}`} aria-current={current === r.key ? 'page' : undefined}
              className={`rounded-full border px-2.5 py-1 text-xs font-bold ${current === r.key ? 'border-navy-700 bg-navy-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'}`}>{r.label}</Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

function Steps({ steps, now }: { steps: string[]; now: number }) {
  if (!steps.length) return null;
  return (
    <div className="flex flex-col gap-1.5" data-steps>
      <p className="text-xs font-bold text-slate-500">{steps.length}段階中 {now + 1}段階目：<span className="text-navy-800">{steps[now]}</span></p>
      <ol className="flex gap-1" aria-label="進み具合">
        {steps.map((s, i) => (
          <li key={s} className="flex min-w-0 flex-1 flex-col gap-1" aria-current={i === now ? 'step' : undefined}>
            <span className={`h-1.5 rounded-full ${i < now ? 'bg-leaf-500' : i === now ? 'bg-mustard-500' : 'bg-slate-200'}`} />
            <span className={`hidden truncate text-[10px] sm:block ${i === now ? 'font-black text-navy-800' : 'text-slate-500'}`}>{s}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Contact({ kind }: { kind: RoleView['contact'] }) {
  if (kind === 'internal') return null;
  return (
    <div className="flex flex-wrap gap-2" data-contact>
      <a href={LINE_URL} className="btn-outline inline-flex items-center gap-1.5 text-sm"><MessageCircle className="h-4 w-4" />LINEで相談</a>
      <a href={PHONE_TEL} className="btn-outline inline-flex items-center gap-1.5 text-sm"><Phone className="h-4 w-4" />{PHONE_DISPLAY}</a>
      <span className="self-center text-xs text-slate-500">{kind === 'customer' ? '担当者がお答えします' : '事業者窓口'}</span>
    </div>
  );
}


/** AIからの確認電話（立場ごと）。運営（SV・本部）は「AIが拾った要対応」とAI電話の状態を出す */
export function AiCallCard({ p }: { p: AiCallPattern }) {
  const internal = p.kind === 'internal';
  const m = p.myPage;
  return (
    <section className="card flex flex-col gap-3 border-l-4 border-l-navy-500 p-4" aria-labelledby={`ai-${p.audience}`} data-ai-call={p.audience}>
      <div className="flex flex-wrap items-center gap-2">
        <Bot className="h-5 w-5 shrink-0 text-navy-500" aria-hidden />
        <h2 id={`ai-${p.audience}`} className="text-sm font-black text-navy-800">{internal ? 'AIが拾った要対応・AI電話の状態' : 'AIからの確認電話'}</h2>
      </div>
      <ul className="flex flex-wrap gap-1.5" aria-label="状態">
        {m.status.map((s) => <li key={s.label}><Pill tone={s.tone}>{s.label}</Pill></li>)}
      </ul>

      {m.nextCall && (
        <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3" data-ai-next>
          <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-navy-500" aria-hidden />
          <div className="min-w-0 text-sm">
            <p className="font-black text-navy-800">AIから確認電話予定：{m.nextCall.when}</p>
            <p className="text-slate-600">用件：{m.nextCall.purpose}</p>
            <p className="text-xs text-slate-500" data-caller-id>{CALLER_ID.number ? `発信番号：${CALLER_ID.number}` : CALLER_ID.label}（決まり次第ここに表示します）。最初に「自動音声（AI）です」とお伝えします。</p>
          </div>
        </div>
      )}

      {m.watch && (
        <ul className="flex flex-col gap-1.5" data-ai-watch>
          {m.watch.map((w) => (
            <li key={w.label} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 text-slate-700">{w.label}</span>
              <Pill tone={w.tone}>{w.count}</Pill>
            </li>
          ))}
        </ul>
      )}

      {!internal && (
        <div className="grid gap-2 text-xs sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="font-black text-navy-800">AIがお電話すること</p>
            <ul className="mt-1 list-disc pl-4 leading-relaxed text-slate-600">{p.aiTasks.map((t) => <li key={t.key}>{t.label}</li>)}</ul>
          </div>
          <div className="rounded-xl border border-coral-500/40 bg-coral-50/40 p-3">
            <p className="font-black text-coral-700">{p.kind === 'business' ? '本部担当者・SVがお話しすること' : '担当者がお話しすること'}</p>
            <ul className="mt-1 list-disc pl-4 leading-relaxed text-slate-600">{p.handoffs.map((h) => <li key={h.key}>{h.label}（{HANDOFF_LABEL[h.to]}）</li>)}<li>金額の確定・交渉（AIは扱いません）</li></ul>
          </div>
        </div>
      )}

      {m.recent && (
        <div className="text-xs" data-ai-recent>
          <p className="font-black text-slate-700">直近の通話（お話の記録・確定事項ではありません）</p>
          <ul className="mt-1 flex flex-col gap-1">
            {m.recent.map((r) => (
              <li key={r.when} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-600"><Pill tone={r.tone}>{r.purpose}</Pill><span>{r.when}</span><span className="min-w-0">{r.result}</span></li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2" data-ai-switch>
        {m.switchTo.map((s) => (
          <button key={s.label} type="button" data-switch={s.to} className="btn-outline inline-flex max-w-full items-center gap-1.5 text-left text-sm">
            <ArrowRightLeft className="h-4 w-4 shrink-0" aria-hidden />
            <span className="min-w-0">{s.label}{s.note && <span className="block text-[11px] font-normal text-slate-500">{s.note}</span>}</span>
          </button>
        ))}
        {!internal && (
          <>
            <button type="button" className="btn-outline inline-flex items-center gap-1.5 text-sm"><CalendarClock className="h-4 w-4 shrink-0" aria-hidden />日時を変える</button>
            <button type="button" className="btn-outline inline-flex items-center gap-1.5 text-sm"><PhoneOff className="h-4 w-4 shrink-0" aria-hidden />AIからの電話を止める</button>
          </>
        )}
      </div>

      <p className="text-[11px] leading-relaxed text-slate-500">
        {internal
          ? 'AIは要対応を拾って知らせるだけです。可否・費用・条件・督促の最終対応・クレームは担当者が判断します。'
          : '通話の最初に自動音声（AI）であることをお伝えし、録音・記録はご同意いただいた場合だけ行います。金額はお電話で読み上げず、交渉や判断もしません。「担当者」とおっしゃれば、いつでも切り替えます。口座番号や暗証番号を伺うことはありません。'}
      </p>
    </section>
  );
}

export function RoleMyPage({ role }: { role: RoleView }) {
  const ai = aiCallFor(role.key);
  const keys = Object.keys(role.sections) as SectionKey[];
  return (
    <div className="flex flex-col gap-4" data-role={role.key}>
      {/* 最初の画面：いま */}
      <section className="card flex flex-col gap-3 p-4 sm:p-5" aria-labelledby="now">
        <p className="text-xs font-bold text-slate-500">{role.home.eyebrow}</p>
        <h2 id="now" className="text-xl font-black leading-snug text-navy-800">{role.home.headline}</h2>
        <p className="text-sm leading-relaxed text-slate-600">{role.home.sub}</p>
        <Steps steps={role.home.steps} now={role.home.stepNow} />
      </section>

      {/* 料金の状態（事業者・運営だけ。金額は出さない） */}
      {role.billing && (
        <section className="card flex flex-col gap-2 border-l-4 border-l-mustard-500 p-4" aria-labelledby="billing" data-billing>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="billing" className="text-sm font-black text-navy-800">料金の状態</h2>
            <span className="text-xs font-bold text-slate-500">{role.billing.plan}</span>
            <Pill tone={role.billing.tone}>{role.billing.state}</Pill>
          </div>
          <dl className="flex flex-col gap-1 text-sm">
            {role.billing.rows.map((r) => (
              <div key={r.k} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <dt className="text-slate-500">{r.k}</dt>
                <dd className="flex items-center gap-1.5 text-right font-bold text-slate-800">{r.tone && <Pill tone={r.tone}>{TONE_WORD[r.tone]}</Pill>}{r.v}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {/* 次にやること（最大3件） */}
      <section className="flex flex-col gap-2" aria-labelledby="next">
        <h2 id="next" className="text-sm font-black text-navy-800">次にやること</h2>
        <ul className="flex flex-col gap-2">
          {role.next.slice(0, 3).map((n) => (
            <li key={n.label} className="card flex items-center gap-3 p-3">
              <Pill tone={n.tone}>{TONE_WORD[n.tone]}</Pill>
              <span className="min-w-0 flex-1 text-sm font-bold text-slate-800">{n.label}{n.due && <span className="block text-xs font-normal text-slate-500">{n.due}</span>}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
            </li>
          ))}
        </ul>
      </section>

      {/* AIからの確認電話（対象の立場だけ） */}
      {ai && <AiCallCard p={ai} />}

      {/* 大項目：タップで開く */}
      <section className="flex flex-col gap-2" aria-labelledby="menu">
        <h2 id="menu" className="text-sm font-black text-navy-800">メニュー</h2>
        <div className="flex flex-col divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {keys.map((k) => {
            const s = role.sections[k]!;
            return (
              <details key={k} className="group" data-section={k}>
                <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-black text-navy-800">{SECTION_LABEL[k]}</span>
                    <span className="block text-xs text-slate-500">{s.summary}</span>
                  </span>
                  {s.badge && <Pill tone={s.badge.tone}>{s.badge.text}</Pill>}
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition group-open:rotate-180" aria-hidden />
                </summary>
                <div className="flex flex-col gap-3 bg-slate-50/60 px-4 pb-4 pt-1">
                  {s.rows && (
                    <dl className="flex flex-col gap-1.5 text-sm">
                      {s.rows.map((r) => (
                        <div key={r.k} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                          <dt className="text-slate-500">{r.k}</dt>
                          <dd className="flex items-center gap-1.5 text-right font-bold text-slate-800">{r.tone && <Pill tone={r.tone}>{TONE_WORD[r.tone]}</Pill>}{r.v}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {s.note && <p className="text-xs leading-relaxed text-slate-600">{s.note}</p>}
                  {s.branches && (
                    <ul className="flex flex-col gap-1.5">
                      {s.branches.map((b) => (
                        <li key={b.label} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-navy-700">
                          <span className="min-w-0 flex-1">{b.label}{b.note && <span className="ml-1 text-xs font-normal text-slate-500">（{b.note}）</span>}</span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      </section>

      <Contact kind={role.contact} />

      {/* 設計メモ（モックだけ） */}
      <section className="rounded-2xl border border-dashed border-slate-300 p-4 text-xs leading-relaxed text-slate-600" data-design-note>
        <p className="font-black text-slate-700">設計メモ（モックだけに表示）</p>
        <p className="mt-1">対象：{role.who}。大項目 {keys.length} 個（基本の9項目のうち {CORE_KEYS.filter((c) => role.sections[c]).length} 個を表示）。</p>
        {Object.keys(role.hidden).length > 0 && (
          <ul className="mt-1 list-disc pl-5">
            {(Object.entries(role.hidden) as [SectionKey, string][]).map(([k, why]) => <li key={k}>「{SECTION_LABEL[k]}」は出さない：{why}</li>)}
          </ul>
        )}
      </section>
    </div>
  );
}
