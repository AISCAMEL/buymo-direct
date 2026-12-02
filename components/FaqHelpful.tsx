'use client';

import { useState } from 'react';

// よくある質問の「解決しましたか？」。いいえ → その質問を引き継いでAIチャットを開く。
export function FaqHelpful({ question }: { question: string }) {
  const [done, setDone] = useState(false);
  if (done) return <p className="mt-3 text-xs font-bold text-accent-700">ありがとうございます。</p>;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
      <span className="text-slate-500">解決しましたか？</span>
      <button type="button" onClick={() => setDone(true)} className="rounded-full border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-600 hover:bg-slate-50">
        はい
      </button>
      <button
        type="button"
        onClick={() =>
          window.dispatchEvent(
            new CustomEvent('buymo:open-chat', { detail: { question: `「${question}」について、もう少しくわしく教えてください。` } }),
          )
        }
        className="rounded-full bg-accent-600 px-3 py-1.5 font-black text-white hover:bg-accent-700"
      >
        いいえ → AIチャットで聞く
      </button>
    </div>
  );
}
