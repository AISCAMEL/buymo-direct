import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, Target } from 'lucide-react';
import { requireDealer } from '@/lib/dealer';
import { getDealerAcademy } from '@/lib/academy-server';
import { findLesson, LESSON_UPDATED } from '@/lib/academy';
import { LessonFinish } from '@/components/LessonFinish';
import { completeLesson } from '../actions';

export const dynamic = 'force-dynamic';

export default async function LessonPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const f = findLesson(id);
  if (!f) notFound();
  const { dealer } = await requireDealer();
  const a = await getDealerAcademy(dealer.dealerId);
  const { lesson, course, prev, next } = f;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/dealer/academy" className="inline-flex items-center gap-1 text-sm font-bold text-slate-500 hover:text-navy-600">
        <ArrowLeft className="h-4 w-4" />アカデミーに戻る
      </Link>

      {sp.done && <p className="rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800">レッスン {sp.done} を修了しました。次はこちらです。</p>}
      {sp.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">修了を記録できませんでした。時間をおいてもう一度お試しください。</p>}

      <header>
        <p className="text-xs font-bold text-slate-500">コース{course.no}　{course.title}{course.required ? '（必修）' : ''}</p>
        <h1 className="mt-1 text-2xl font-black text-navy-800">{lesson.id}　{lesson.title}</h1>
        <p className="mt-1 text-xs text-slate-400">最終更新日 {LESSON_UPDATED}</p>
      </header>

      {lesson.goal && (
        <p className="flex items-start gap-2 rounded-xl bg-accent-50 p-3 text-sm">
          <Target className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" /><span><b>このレッスンの目的：</b>{lesson.goal}</span>
        </p>
      )}

      <section className="card p-5">
        <h2 className="font-black">要点</h2>
        <ul className="mt-2 space-y-2 text-[15px] leading-relaxed">
          {lesson.points.map((p, i) => (
            <li key={i} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-500" /><span>{p}</span></li>
          ))}
        </ul>
      </section>

      <LessonFinish
        quiz={lesson.quiz}
        checklist={lesson.checklist}
        done={a.done.has(lesson.id)}
        action={completeLesson.bind(null, lesson.id)}
      />

      <nav className="flex justify-between gap-2 border-t border-slate-100 pt-4 text-sm font-bold">
        {prev ? <Link href={`/dealer/academy/${prev.id}`} className="flex items-center gap-1 text-slate-500 hover:text-navy-600"><ArrowLeft className="h-4 w-4" />{prev.id} {prev.title}</Link> : <span />}
        {next && <Link href={`/dealer/academy/${next.id}`} className="flex items-center gap-1 text-slate-500 hover:text-navy-600">{next.id} {next.title}<ArrowRight className="h-4 w-4" /></Link>}
      </nav>
    </div>
  );
}
