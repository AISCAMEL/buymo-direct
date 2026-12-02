import Link from 'next/link';
import { GraduationCap, CheckCircle2, Circle, Lock, ArrowRight, Award } from 'lucide-react';
import { requireDealer } from '@/lib/dealer';
import { getDealerAcademy } from '@/lib/academy-server';
import { COURSES, STEPS, ALL_LESSONS, courseDone, nextLesson } from '@/lib/academy';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'アカデミー | 加盟店' };

export default async function DealerAcademyPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const sp = await searchParams;
  const { dealer } = await requireDealer();
  const a = await getDealerAcademy(dealer.dealerId);
  const next = nextLesson(a.done);
  const total = ALL_LESSONS.length;
  const pct = Math.round((a.done.size / total) * 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black text-navy-800">
            <GraduationCap className="h-6 w-6 text-accent-600" />BUYMO加盟店アカデミー
          </h1>
          <p className="mt-1 text-sm text-slate-600">未経験から「車の買取で稼げる加盟店」へ。10コース・48レッスン。好きな時間に、自分のペースで学べます。</p>
        </div>
        {next && (
          <Link href={`/dealer/academy/${next.id}`} className="btn-accent">
            {a.done.size === 0 ? '最初のレッスンを始める' : `続きから：${next.id} ${next.title}`}<ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>

      {!a.ready && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          いまは学習の記録を保存できません（本部で準備中）。レッスンは読めますが、修了は記録されません。
        </p>
      )}
      {sp.all && <p className="rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800">全レッスンを修了しました。おつかれさまでした！</p>}

      <section className="card p-5">
        <div className="flex items-center justify-between text-sm">
          <span className="font-bold">進み具合</span>
          <span className="tabular-nums text-slate-600">{a.done.size} / {total} レッスン（{pct}%）</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-accent-500" style={{ width: `${pct}%` }} />
        </div>
        <ol className="mt-4 grid gap-2 sm:grid-cols-3">
          {STEPS.map((s) => {
            const reached = a.level >= s.step;
            return (
              <li key={s.step} className={`rounded-xl border p-3 text-sm ${reached ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200'}`}>
                <p className="flex items-center gap-1.5 font-black">
                  {reached ? <Award className="h-4 w-4 text-emerald-600" /> : <Lock className="h-4 w-4 text-slate-400" />}
                  {s.name}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">コース{s.courses[0]}〜{s.courses[s.courses.length - 1]}を修了すると</p>
                <p className={`mt-1 text-xs font-bold ${reached ? 'text-emerald-700' : 'text-slate-700'}`}>{reached ? '修了済み：' : ''}{s.unlock}</p>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="space-y-3">
        {COURSES.map((c) => {
          const d = courseDone(c, a.done);
          const complete = d === c.lessons.length;
          return (
            <details key={c.no} className="card p-4" open={!complete && next?.course === c.no}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="text-xs font-bold text-slate-500">コース{c.no}{c.required ? '（必修）' : ''}</span>
                  <span className="block font-black">{c.title}</span>
                </span>
                <span className={`badge shrink-0 ${complete ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                  {complete ? '修了' : `${d} / ${c.lessons.length}`}
                </span>
              </summary>
              <ul className="mt-3 divide-y divide-slate-100">
                {c.lessons.map((l) => (
                  <li key={l.id}>
                    <Link href={`/dealer/academy/${l.id}`} className="flex items-center gap-2 py-2 text-sm hover:text-navy-600">
                      {a.done.has(l.id) ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> : <Circle className="h-4 w-4 shrink-0 text-slate-300" />}
                      <span className="tabular-nums text-slate-400">{l.id}</span>
                      <span className="font-bold">{l.title}</span>
                      {l.quiz.length > 0 && <span className="ml-auto shrink-0 text-xs text-slate-400">確認テスト{l.quiz.length}問</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
      </section>

      <p className="text-xs text-slate-400">動画の研修は <Link href="/dealer/onboarding" className="underline">はじめに・研修</Link> にあります。法令・税・料金の数字は、制度の改正や料金の改定にあわせて本部が更新します。</p>
    </div>
  );
}
