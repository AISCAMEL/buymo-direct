import Link from 'next/link';
import { ChevronRight, BookOpen } from 'lucide-react';

// 使い方ガイドの共通の見た目（マイページ・加盟店ページ）。
// 「どこに何があるか」（メニューのグループごと）→「よくある流れ」（番号つきの手順）→「よくある質問」の順。

export type GuideGroup = { title: string; note?: string; items: { href: string; label: string; text: string }[] };
export type GuideFlow = { title: string; steps: { t: string; d: string; href?: string }[] };
export type GuideFaq = { q: string; a: string };

export function GuideView({ eyebrow, title, lead, flows, groups, faqs, back }: {
  eyebrow: string;
  title: string;
  lead: string;
  flows: GuideFlow[];
  groups: GuideGroup[];
  faqs: GuideFaq[];
  back: { href: string; label: string };
}) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <header className="rounded-[18px] bg-navy-800 px-5 py-6 text-white">
        <p className="text-xs font-bold tracking-widest text-accent-200">{eyebrow}</p>
        <h1 className="mt-1 text-2xl font-black leading-snug">{title}</h1>
        <p className="mt-1 text-sm text-white/80">{lead}</p>
      </header>

      {/* よくある流れ */}
      <section className="grid gap-4 md:grid-cols-2">
        {flows.map((f) => (
          <div key={f.title} className="card p-5">
            <h2 className="mb-4 text-lg font-black text-navy-800">{f.title}</h2>
            <ol className="space-y-3">
              {f.steps.map((s, i) => (
                <li key={s.t} className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-500 text-xs font-black text-white">{i + 1}</span>
                  <span className="flex min-w-0 flex-col">
                    {s.href ? (
                      <Link href={s.href} className="font-bold text-navy-800 underline decoration-accent-500/40 underline-offset-2 hover:text-accent-600">{s.t}</Link>
                    ) : (
                      <b className="text-navy-800">{s.t}</b>
                    )}
                    <span className="text-sm leading-relaxed text-slate-600">{s.d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </section>

      {/* どこに何があるか */}
      <section>
        <h2 className="mb-1 text-xl font-black text-navy-800">どこに何があるか</h2>
        <p className="mb-4 text-sm text-slate-600">左（スマホは上）のメニューと同じ並びです。押すとその画面が開きます。</p>
        <div className="space-y-5">
          {groups.map((g) => (
            <div key={g.title}>
              <h3 className="mb-2 text-sm font-black text-slate-500">{g.title}{g.note && <span className="ml-2 font-bold text-slate-400">{g.note}</span>}</h3>
              <ul className="grid gap-2 sm:grid-cols-2">
                {g.items.map((it) => (
                  <li key={it.href}>
                    <Link href={it.href} className="card flex h-full items-start gap-2 p-4 transition hover:shadow-md">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <b className="text-navy-800">{it.label}</b>
                        <span className="text-sm leading-relaxed text-slate-600">{it.text}</span>
                      </span>
                      <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-accent-600" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* よくある質問 */}
      <section>
        <h2 className="mb-3 text-xl font-black text-navy-800">よくある質問</h2>
        <div className="space-y-2">
          {faqs.map((f) => (
            <details key={f.q} className="card p-4">
              <summary className="cursor-pointer font-bold text-navy-800">{f.q}</summary>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <Link href={back.href} className="btn-primary self-center">{back.label}</Link>
    </div>
  );
}

/** 各ページの上に置く「使い方ガイド」への入口（小さな帯）。 */
export function GuideLink({ href, text }: { href: string; text: string }) {
  return (
    <Link href={href} className="flex items-center justify-between gap-2 rounded-xl bg-navy-50 px-4 py-3 text-sm font-bold text-navy-700 transition hover:bg-navy-100">
      <span className="flex items-center gap-2"><BookOpen className="h-4 w-4 shrink-0" />{text}</span>
      <ChevronRight className="h-4 w-4 shrink-0" />
    </Link>
  );
}
