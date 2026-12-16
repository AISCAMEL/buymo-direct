'use client';
import { useState } from 'react';

/** 長い文（SQL など）をクリップボードにコピーするボタン。コピーできない環境では中身を表示して選べるようにする */
export function CopyTextButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'show'>('idle');
  async function copy() {
    try { await navigator.clipboard.writeText(text); setState('copied'); }
    catch { setState('show'); }
  }
  return (
    <div className="space-y-2">
      <button type="button" onClick={copy} className="rounded-lg bg-navy-700 px-4 py-2 text-sm font-bold text-white hover:bg-navy-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
        {state === 'copied' ? 'コピーしました' : label}
      </button>
      {state === 'show' && (
        <textarea readOnly value={text} rows={8} className="w-full rounded border p-2 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} aria-label="設定用の文（すべて選んでコピーしてください）" />
      )}
    </div>
  );
}
