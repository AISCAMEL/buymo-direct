import Link from 'next/link';
import { createServiceClient } from '@/lib/supabase/service';
import { ALL_LESSONS, COURSES, STEPS, levelOf, nextLesson, isMissingTable } from '@/lib/academy';
import { formatDateTime } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function AdminAcademyPage() {
  const svc = createServiceClient();
  const [{ data: dealers }, { data: rows, error }] = await Promise.all([
    svc.from('dealers').select('id, name, status').order('created_at', { ascending: false }).limit(500),
    svc.from('academy_progress').select('dealer_id, lesson_id, completed_at').limit(20000),
  ]);
  const notReady = isMissingTable(error);
  const byDealer = new Map<string, { done: Set<string>; last: string | null }>();
  for (const r of (rows ?? []) as { dealer_id: string; lesson_id: string; completed_at: string }[]) {
    const e = byDealer.get(r.dealer_id) ?? { done: new Set<string>(), last: null };
    e.done.add(r.lesson_id);
    if (!e.last || r.completed_at > e.last) e.last = r.completed_at;
    byDealer.set(r.dealer_id, e);
  }
  const list = ((dealers ?? []) as { id: string; name: string; status: string | null }[]).map((d) => {
    const e = byDealer.get(d.id) ?? { done: new Set<string>(), last: null };
    return { ...d, done: e.done, last: e.last, level: levelOf(e.done), next: nextLesson(e.done) };
  });

  // つまずき：着手した加盟店のうち、次のレッスンとして止まっている数が多いもの
  const stuck = new Map<string, number>();
  for (const d of list) if (d.done.size > 0 && d.next) stuck.set(d.next.id, (stuck.get(d.next.id) ?? 0) + 1);
  const stuckTop = [...stuck.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const levelCount = [0, 1, 2, 3].map((lv) => list.filter((d) => d.level === lv).length);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-black">アカデミー管理</h1>
        <p className="mt-1 text-sm text-slate-600">
          加盟店ごとの進み具合と到達ステップ。ステップ1（コース0〜2）修了で案件の受付、ステップ2（コース3〜7）修了で立て替え申請ができます。
          全{COURSES.length}コース・{ALL_LESSONS.length}レッスン。
        </p>
      </div>

      {notReady && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <b>データベースの設定が必要です。</b> SQL Editor で <code className="mx-1 rounded bg-white px-1">supabase/migrations/20240801_academy_progress.sql</code> を実行してください。
          実行するまでは修了が記録されず、ロックもかかりません。
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {['未修了', ...STEPS.map((s) => s.name)].map((label, i) => (
          <div key={label} className="card p-3">
            <p className="text-xs font-bold text-slate-500">{label}</p>
            <p className="text-2xl font-black tabular-nums">{levelCount[i]}</p>
          </div>
        ))}
      </div>

      {stuckTop.length > 0 && (
        <section className="card p-4">
          <h2 className="font-black">止まっているレッスン</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {stuckTop.map(([id, n]) => {
              const l = ALL_LESSONS.find((x) => x.id === id);
              return <li key={id}><b>{id}</b> {l?.title}：{n}店</li>;
            })}
          </ul>
        </section>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr><th className="p-3">加盟店</th><th className="p-3">到達</th><th className="p-3">修了</th><th className="p-3">次のレッスン</th><th className="p-3">最後に学んだ日</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.map((d) => (
              <tr key={d.id}>
                <td className="p-3 font-bold"><Link href="/admin/dealers" className="hover:underline">{d.name}</Link></td>
                <td className="p-3">{d.level === 0 ? <span className="badge bg-slate-100 text-slate-600">未修了</span> : <span className="badge bg-emerald-100 text-emerald-700">{STEPS[d.level - 1].name}</span>}</td>
                <td className="p-3 tabular-nums">{d.done.size} / {ALL_LESSONS.length}</td>
                <td className="p-3">{d.next ? `${d.next.id} ${d.next.title}` : '全修了'}</td>
                <td className="p-3 text-slate-500">{d.last ? formatDateTime(d.last) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
