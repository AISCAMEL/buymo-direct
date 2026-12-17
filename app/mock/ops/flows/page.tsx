import Link from 'next/link';
import { OpsFrame, OPS } from '@/components/OpsMock';
import { ACTOR_LABEL, FLOWS, flowByKey } from '@/lib/ops/flows';

export const metadata = { title: 'パターン別の運用フロー｜BUYMO（法務確認前）', robots: { index: false, follow: false } };

const ACTOR_CLS: Record<string, string> = {
  customer: 'bg-coral-50 text-coral-700', buyer: 'bg-coral-50 text-coral-700', seller: 'bg-coral-50 text-coral-700',
  buymo: 'bg-navy-50 text-navy-700', shop: 'bg-mustard-50 text-mustard-ink', franchise: 'bg-mustard-50 text-mustard-ink',
  system: 'bg-slate-100 text-slate-600', transport: 'bg-leaf-50 text-leaf-700', ai: 'bg-white text-navy-700 border border-navy-500',
};

export default async function FlowsPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const p = (await searchParams).p;
  const flow = flowByKey(p ?? 'kaitori') ?? FLOWS[0];
  return (
    <OpsFrame current={`${OPS}/flows`} title="パターン別の運用フロー" lead="誰が・何をして・お客様の画面に何が出て・どんな通知とお金の動きがあるかを、取引のパターンごとに並べています。">
      <nav aria-label="パターン" className="flex flex-wrap gap-2">
        {FLOWS.map((f) => (
          <Link key={f.key} href={`${OPS}/flows?p=${f.key}`} aria-current={f.key === flow.key ? 'page' : undefined}
            className={`rounded-full border px-3 py-1.5 text-sm font-bold ${f.key === flow.key ? 'border-mustard-500 bg-mustard-50 text-mustard-ink' : 'border-slate-300 bg-white text-slate-700'}`}>{f.title}</Link>
        ))}
      </nav>
      <section className="card card-accent flex flex-col gap-2 p-5" data-flow={flow.key}>
        <h2 className="text-xl font-black text-navy-800">{flow.title}</h2>
        <p className="text-sm font-bold text-slate-600">{flow.who}</p>
        <p className="text-sm text-slate-700">{flow.summary}</p>
      </section>
      <ol className="flex flex-col gap-2">
        {flow.steps.map((s, i) => (
          <li key={i} className="card flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:gap-4">
            <div className="flex shrink-0 items-center gap-2 sm:w-40">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-navy-700 text-xs font-black text-white">{i + 1}</span>
              <span className={`rounded px-2 py-0.5 text-xs font-black ${ACTOR_CLS[s.actor]}`}>{ACTOR_LABEL[s.actor]}</span>
            </div>
            <div className="flex min-w-0 flex-col gap-1 text-sm">
              <p className="font-bold text-navy-800">{s.do}</p>
              {s.shows && <p className="text-slate-600"><span className="font-bold text-slate-500">画面：</span>{s.shows}</p>}
              {s.notify && <p className="text-slate-600"><span className="font-bold text-slate-500">通知：</span>{s.notify}</p>}
              {s.money && <p className="text-slate-600"><span className="font-bold text-slate-500">お金：</span>{s.money}</p>}
            </div>
          </li>
        ))}
      </ol>
      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">ルール</h2>
        <ul className="list-disc pl-5 text-sm text-slate-700">{flow.rules.map((r) => <li key={r} className="mt-1">{r}</li>)}</ul>
        <p className="text-sm">関連する文書：{flow.docs.map((d) => <Link key={d} href={`/mock/legal/${d}`} className="mr-2 font-bold text-accent-600 underline">{d}</Link>)}</p>
      </section>
    </OpsFrame>
  );
}
