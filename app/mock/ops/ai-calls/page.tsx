import Link from 'next/link';
import { Bot, ShieldCheck, UserRound } from 'lucide-react';
import { OpsFrame, OPS } from '@/components/OpsMock';
import { AiCallCard, Pill } from '@/components/ops/RoleMyPage';
import {
  AI_CALL_PATTERNS, AI_NEVER, CALL_RULES, CLOSING, HANDOFF_LABEL, NOT_IDENTIFIED, OPENING, OUTCOME_LABEL, PRINCIPLES, RECORD_FIELDS,
  SAMPLE_RECORDS, UNIVERSAL_HANDOFF, checkRecord, type ScriptLine,
} from '@/lib/ops/ai-call';
import { jpDateTime } from '@/lib/ops/sample-date';

export const dynamic = 'force-static';
export const metadata = { title: 'AI電話の設計（モック）｜BUYMO', robots: { index: false, follow: false } };

const H2 = 'h-accent text-lg font-black text-navy-800';
const KIND_LABEL = { customer: 'お客様へ電話', business: '事業者へ電話', internal: '運営への知らせ（電話はしない）' } as const;

function Script({ lines, tone }: { lines: ScriptLine[]; tone?: 'muted' }) {
  return (
    <ol className="flex flex-col gap-1.5">
      {lines.map((l) => (
        <li key={l.step + l.say} className={`flex flex-col gap-0.5 rounded-lg border px-3 py-2 text-sm sm:flex-row sm:gap-3 ${tone === 'muted' ? 'border-slate-200 bg-slate-50 text-slate-600' : 'border-navy-500/30 bg-white text-slate-800'}`}>
          <span className="w-28 shrink-0 text-xs font-black text-navy-700">{l.step}</span>
          <span className="min-w-0 leading-relaxed">{l.say}</span>
        </li>
      ))}
    </ol>
  );
}

export default function AiCallsPage() {
  const roleKeys = new Set(['kaitori', 'c2c_seller', 'c2c_buyer', 'listing', 'franchise_review', 'franchise', 'sv', 'hq']);
  return (
    <OpsFrame current={`${OPS}/ai-calls`} title="AI電話（自動音声の確認電話）" lead="担当者からの電話のうち、お知らせ・確認・日程調整・聞き取り・リマインドをAI（自動音声）に任せる設計です。金額の確定・交渉・可否の判断・クレーム・解約はAIにさせず、担当者へ引き継ぎます。AI電話サービスの選定・契約はしていません。">
      <section className="flex flex-col gap-3" data-ai-principles>
        <h2 className={H2}>守ること（全立場共通）</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {PRINCIPLES.map((p) => (
            <div key={p.title} className="card flex flex-col gap-2 p-4">
              <p className="flex items-center gap-2 font-black text-navy-800"><ShieldCheck className="h-4 w-4 shrink-0 text-leaf-700" aria-hidden />{p.title}</p>
              <ul className="list-disc pl-5 text-sm leading-relaxed text-slate-700">{p.items.map((i) => <li key={i}>{i}</li>)}</ul>
            </div>
          ))}
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="card flex flex-col gap-2 border-coral-500/50 bg-coral-50/40 p-4">
            <p className="font-black text-coral-700">AIにさせないこと</p>
            <ul className="list-disc pl-5 text-sm leading-relaxed text-slate-700">{AI_NEVER.map((i) => <li key={i}>{i}</li>)}</ul>
          </div>
          <div className="card flex flex-col gap-2 p-4">
            <p className="flex items-center gap-2 font-black text-navy-800"><UserRound className="h-4 w-4 shrink-0" aria-hidden />必ず担当者へ引き継ぐとき（全立場）</p>
            <ul className="list-disc pl-5 text-sm leading-relaxed text-slate-700">{UNIVERSAL_HANDOFF.map((h) => <li key={h.key}>{h.label}</li>)}</ul>
            <p className="text-xs text-slate-500">事業者（掲載店・加盟店審査中・加盟店）の場合、引き継ぎ先は本部担当者。営業の進め方の相談はSV。</p>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-3" data-ai-flow>
        <h2 className={H2}>1回の電話の流れ（台本の骨組み）</h2>
        <p className="text-sm text-slate-600">①冒頭（AIの明示・録音の同意・本人確認・切り替えの案内）→ ②立場ごとの本文 → ③締め（要約の読み上げ・問い合わせ先）。</p>
        <p className="text-xs font-black text-slate-500">① 冒頭（共通）</p>
        <Script lines={OPENING} />
        <Script lines={[NOT_IDENTIFIED]} tone="muted" />
        <p className="text-xs font-black text-slate-500">③ 締め（共通）</p>
        <Script lines={CLOSING} />
        <div className="card p-4">
          <p className="font-black text-navy-800">かける時間・回数</p>
          <ul className="mt-1 list-disc pl-5 text-sm leading-relaxed text-slate-700">{CALL_RULES.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      </section>

      <section className="flex flex-col gap-3" data-ai-patterns>
        <h2 className={H2}>立場ごとのパターン（8通り）</h2>
        <p className="text-sm text-slate-600">タップで開くと、AIに任せること・担当者へ引き継ぐこと・台本の本文・記録・マイページの表示・通知の出し方が見られます。</p>
        <div className="flex flex-col divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {AI_CALL_PATTERNS.map((p) => (
            <details key={p.audience} className="group" data-section={p.audience}>
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-4 py-3 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
                <Bot className="h-4 w-4 shrink-0 text-navy-500" aria-hidden />
                <span className="min-w-0 flex-1 font-black text-navy-800">{p.label}</span>
                <Pill tone={p.kind === 'internal' ? 'info' : 'wait'}>{KIND_LABEL[p.kind]}</Pill>
              </summary>
              <div className="flex flex-col gap-4 bg-slate-50/60 px-4 pb-4 pt-2">
                {p.kind !== 'internal' ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <p className="text-sm font-black text-navy-800">AIに任せる</p>
                      <ul className="mt-1 list-disc pl-5 text-sm leading-relaxed text-slate-700">{p.aiTasks.map((t) => <li key={t.key}>{t.label}</li>)}</ul>
                    </div>
                    <div className="rounded-xl border border-coral-500/40 bg-white p-3">
                      <p className="text-sm font-black text-coral-700">担当者へ引き継ぐ（AIは判断・交渉しない）</p>
                      <ul className="mt-1 list-disc pl-5 text-sm leading-relaxed text-slate-700">{p.handoffs.map((h) => <li key={h.key}>{h.label} → {HANDOFF_LABEL[h.to]}</li>)}<li>＋ 全立場共通の引き継ぎ条件</li></ul>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-700">AIはお客様・事業者に電話をかけず、止まっている案件・期限切れ・未払い・上限到達・AI電話からの引き継ぎを拾って、{p.label}に知らせます。判断と対応は{p.label}の担当者が行います。</p>
                )}
                <div className="flex flex-col gap-1.5">
                  <p className="text-xs font-black text-slate-500">{p.kind === 'internal' ? '知らせの文面（見本）' : '② 台本の本文（見本。冒頭と締めは共通）'}</p>
                  <Script lines={p.script} />
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
                    <p className="font-black text-navy-800">通話結果の記録（共通項目に加えて）</p>
                    <ul className="mt-1 list-disc pl-5 leading-relaxed text-slate-700">{p.recordExtra.map((r) => <li key={r}>{r}</li>)}</ul>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
                    <p className="font-black text-navy-800">通知の出し方</p>
                    <ul className="mt-1 list-disc pl-5 leading-relaxed text-slate-700"><li>{p.notify.before}</li><li>{p.notify.after}</li><li>{p.notify.handoff}</li></ul>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <p className="text-xs font-black text-slate-500">マイページの表示（{roleKeys.has(p.audience) && <Link href={`${OPS}/roles/${p.audience}`} className="text-navy-700 underline">立場別マイページで見る</Link>}）</p>
                  <AiCallCard p={p} />
                </div>
              </div>
            </details>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3" data-ai-records>
        <h2 className={H2}>通話結果の記録</h2>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          {RECORD_FIELDS.map((f) => (
            <div key={f.k} className="rounded-xl border border-slate-200 bg-white p-3"><dt className="font-black text-navy-800">{f.k}</dt><dd className="text-slate-600">{f.v}</dd></div>
          ))}
        </dl>
        <p className="text-sm text-slate-600">保存の前に点検します（AIの明示がない・同意なしで録音・本人確認なしで「確認できた」・引き継ぎ先がない・要約に金額、のいずれかがあれば保存できません）。見本：</p>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-slate-50 text-slate-600"><tr><th className="px-2 py-2">記録</th><th className="px-2 py-2">立場・用件</th><th className="px-2 py-2">予定</th><th className="px-2 py-2">明示・同意・本人</th><th className="px-2 py-2">結果</th><th className="px-2 py-2">要約・次の対応</th><th className="px-2 py-2">点検</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {SAMPLE_RECORDS.map((r) => {
                const errs = checkRecord(r);
                const p = AI_CALL_PATTERNS.find((x) => x.audience === r.audience)!;
                return (
                  <tr key={r.id} className="align-top">
                    <td className="px-2 py-2 font-bold">{r.id}</td>
                    <td className="px-2 py-2">{p.label}<br /><span className="text-slate-500">{p.aiTasks.find((t) => t.key === r.purpose)?.label}</span></td>
                    <td className="px-2 py-2">{jpDateTime(r.scheduledAt)}</td>
                    <td className="px-2 py-2">{r.disclosed ? 'AI明示あり' : '（不在）'}／{r.consent === 'agreed' ? '同意' : r.consent === 'declined' ? '不同意・録音なし' : '—'}／{r.identity === 'confirmed' ? '本人確認済み' : '—'}</td>
                    <td className="px-2 py-2">{OUTCOME_LABEL[r.outcome]}{r.handoffTo && <><br />→ {HANDOFF_LABEL[r.handoffTo]}（{r.handoffReason}）</>}</td>
                    <td className="px-2 py-2">{r.summary}<br /><span className="text-slate-500">次：{r.nextAction}</span></td>
                    <td className="px-2 py-2">{errs.length ? <Pill tone="alert">{errs.join('・')}</Pill> : <Pill tone="done">点検OK</Pill>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card flex flex-col gap-2 p-4 text-sm">
        <p className="font-black text-navy-800">関連</p>
        <ul className="list-disc pl-5 text-slate-700">
          <li><Link className="text-navy-700 underline" href="/mock/legal/12-ai-calls">文書12：AI電話の設計（契約・規約に入れる条文の案を含む）</Link></li>
          <li><Link className="text-navy-700 underline" href={`${OPS}/roles/franchise_review`}>マイページ：加盟店審査中</Link>／<Link className="text-navy-700 underline" href={`${OPS}/roles/franchise`}>加盟店</Link></li>
          <li><Link className="text-navy-700 underline" href={`${OPS}/flows`}>パターン別の運用フロー</Link></li>
        </ul>
      </section>
    </OpsFrame>
  );
}
