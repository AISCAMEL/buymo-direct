import { Store, UserCog, Mail, Sparkles } from 'lucide-react';
import { FLOW_ACTOR_LABEL, CAMPAIGN_PLAN, type FlowActor, type FlowStep } from '@/lib/shop-flows';

const ACTOR_STYLE: Record<FlowActor, { cls: string; Icon: typeof Store }> = {
  shop: { cls: 'border-navy-200 bg-white text-navy-800', Icon: Store },
  buymo: { cls: 'border-emerald-500 bg-emerald-50 text-emerald-800', Icon: UserCog },
  auto: { cls: 'border-gold-400 bg-gold-50 text-[#5c4410]', Icon: Mail },
};

export function ActorLegend() {
  return (
    <ul className="flex flex-wrap gap-2 text-xs font-bold" aria-label="凡例">
      {(Object.keys(FLOW_ACTOR_LABEL) as FlowActor[]).map((a) => {
        const { cls, Icon } = ACTOR_STYLE[a];
        return (
          <li key={a} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 ${cls}`}>
            <Icon className="h-3.5 w-3.5" aria-hidden />{FLOW_ACTOR_LABEL[a]}
          </li>
        );
      })}
    </ul>
  );
}

/** 申込から開始までの流れ。左に番号、右に「誰が」「何を」。 */
export function MockFlow({ steps, perkLabel }: { steps: FlowStep[]; perkLabel?: string }) {
  const firstPerk = steps.findIndex((s) => s.perkStart);
  return (
    <ol className="flex flex-col gap-0" data-flow>
      {steps.map((s, i) => {
        const { cls, Icon } = ACTOR_STYLE[s.actor];
        return (
          <li key={s.title} className="flex flex-col">
            {i === firstPerk && perkLabel && (
              <div data-perk-start className="my-2 flex items-center gap-2 rounded-xl bg-navy-800 px-3 py-2 text-sm font-black text-white">
                <Sparkles className="h-4 w-4 shrink-0 text-gold-400" aria-hidden />{perkLabel}
              </div>
            )}
            <div className="flex gap-3">
              <div className="flex flex-col items-center">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-600 text-xs font-black text-white">{i + 1}</span>
                {i < steps.length - 1 && <span className="w-0.5 flex-1 bg-navy-100" aria-hidden />}
              </div>
              <div className={`mb-3 flex min-w-0 flex-1 flex-col gap-1 rounded-xl border p-3 ${s.perkStart ? 'ring-2 ring-gold-400' : ''} ${cls}`} data-actor={s.actor}>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5 text-[11px] font-black"><Icon className="h-3 w-3" aria-hidden />{FLOW_ACTOR_LABEL[s.actor]}</span>
                  <b className="text-base text-navy-800">{s.title}</b>
                </p>
                <p className="text-sm text-slate-700">{s.body}</p>
                {s.mock && <p className="text-xs font-bold text-coral-500">モック：{s.mock}</p>}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** キャンペーン案のタイムライン（金額は出さない） */
export function CampaignTimeline() {
  const tone = ['bg-emerald-500 text-white', 'bg-gold-400 text-[#2E2408]', 'bg-navy-600 text-white'];
  return (
    <section aria-labelledby="campaign-h" data-campaign className="flex flex-col gap-3 rounded-[18px] border-2 border-dashed border-gold-400 bg-white p-5">
      <p className="text-xs font-black text-coral-500">キャンペーン {CAMPAIGN_PLAN.status}</p>
      <h2 id="campaign-h" className="text-xl font-black text-navy-800">はじめの3か月の問い合わせ課金</h2>
      <ol className="grid gap-2 sm:grid-cols-3">
        {CAMPAIGN_PLAN.phases.map((p, i) => (
          <li key={p.label} className="flex flex-col gap-1 rounded-xl border border-slate-200 p-3">
            <span className="text-xs font-bold text-slate-500">{p.label}</span>
            <span className={`w-fit rounded-full px-3 py-0.5 text-sm font-black ${tone[i]}`}>{p.state}</span>
            <span className="text-sm text-slate-600">{p.note}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-2" data-campaign-applies>
        <p className="text-xs font-bold text-slate-500">適用する対象（案・未確定）</p>
        <ul className="flex flex-col gap-2">
          {CAMPAIGN_PLAN.appliesTo.map((a) => (
            <li key={a.who} className="flex flex-col gap-1 rounded-xl bg-slate-50 p-3 sm:flex-row sm:items-baseline sm:gap-3">
              <span className="shrink-0 font-black text-navy-800">{a.who}</span>
              <span className={`w-fit shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${a.plan.includes('未定') ? 'bg-coral-50 text-coral-500' : 'bg-emerald-50 text-emerald-800'}`}>{a.plan}</span>
              <span className="text-sm text-slate-600">{a.note}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-xs text-slate-500">単価・対象になる問い合わせの条件は、このページには載せません（審査・契約の際に個別にご案内）。</p>
    </section>
  );
}
