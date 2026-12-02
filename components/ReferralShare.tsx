'use client';

import { useState } from 'react';
import { Copy, Check } from 'lucide-react';

export function ReferralShare({ url, code }: { url: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const text = `中古車の買取・売買ならBUYMO。このリンクから申し込むと特典があります。\n${url}`;
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input readOnly value={url} className="input flex-1 font-mono text-sm" onFocus={(e) => e.currentTarget.select()} aria-label="あなたの紹介リンク" />
        <button
          type="button"
          className="btn-outline shrink-0"
          onClick={async () => {
            try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* noop */ }
          }}
        >
          {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}{copied ? 'コピーしました' : 'コピー'}
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <a href={`https://line.me/R/share?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="btn shrink-0 bg-[#06C755] text-white hover:opacity-90">LINEで送る</a>
        <a href={`mailto:?subject=${encodeURIComponent('BUYMOの紹介')}&body=${encodeURIComponent(text)}`} className="btn-outline">メールで送る</a>
      </div>
      <p className="text-xs text-slate-500">紹介コード：<b className="font-mono text-base tracking-widest text-navy-700">{code}</b>（リンクが使えないときは、このコードをマイページの「紹介する」で入力してもらってもOK）</p>
    </div>
  );
}
