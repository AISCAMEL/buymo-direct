'use client';

// レッスンの確認テストとチェックリスト。全問の答えを確認し、チェックをすべて付けると「修了にする」が押せる。
import { useState } from 'react';
import { CheckCircle2, Eye } from 'lucide-react';
import type { QuizItem } from '@/lib/academy';

export function LessonFinish({
  quiz, checklist, done, action,
}: {
  quiz: QuizItem[];
  checklist: string[];
  done: boolean;
  action: () => Promise<void>;
}) {
  const [shown, setShown] = useState<boolean[]>(quiz.map(() => false));
  const [ok, setOk] = useState<boolean[]>(quiz.map(() => false));
  const [checked, setChecked] = useState<boolean[]>(checklist.map(() => false));
  const ready = done || (ok.every(Boolean) && checked.every(Boolean));

  return (
    <div className="space-y-4">
      {quiz.length > 0 && (
        <section className="card p-5">
          <h2 className="font-black">確認テスト</h2>
          <p className="mt-1 text-xs text-slate-500">自分で答えを考えてから「答えを見る」を押し、合っていたら「正解できた」を押してください。</p>
          <ol className="mt-3 space-y-3">
            {quiz.map((q, i) => (
              <li key={i} className="rounded-xl bg-slate-50 p-3 text-sm">
                <p className="font-bold">Q{i + 1}. {q.q}</p>
                {shown[i] ? (
                  <>
                    <p className="mt-2 rounded-lg bg-white p-2"><b className="text-accent-700">答え：</b>{q.a}</p>
                    <label className="mt-2 flex items-center gap-2 font-bold">
                      <input type="checkbox" checked={ok[i]} onChange={(e) => setOk((p) => p.map((v, j) => (j === i ? e.target.checked : v)))} />
                      正解できた
                    </label>
                  </>
                ) : (
                  <button type="button" onClick={() => setShown((p) => p.map((v, j) => (j === i ? true : v)))} className="btn-outline mt-2 text-xs">
                    <Eye className="h-3.5 w-3.5" />答えを見る
                  </button>
                )}
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-slate-500">間違えたら本文を読み直してから、もう一度答えてみてください。何度でも受け直せます。</p>
        </section>
      )}

      {checklist.length > 0 && (
        <section className="card p-5">
          <h2 className="font-black">チェックリスト</h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {checklist.map((c, i) => (
              <li key={i}>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={checked[i]} onChange={(e) => setChecked((p) => p.map((v, j) => (j === i ? e.target.checked : v)))} />
                  {c}
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}

      <form action={action} className="flex items-center justify-end gap-3">
        {done && <span className="flex items-center gap-1 text-sm font-bold text-emerald-700"><CheckCircle2 className="h-4 w-4" />修了済み</span>}
        <button className="btn-accent" disabled={!ready}>
          {done ? '次のレッスンへ' : quiz.length || checklist.length ? 'テストに合格・修了にする' : '読み終えた・修了にする'}
        </button>
      </form>
    </div>
  );
}
