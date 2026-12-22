'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { agreeContract } from '@/app/contracts/actions';

/** 全文を最後まで読む → 大事な点にチェック → 氏名を入力 → 同意。 */
export function ConsentForm({ id, body, bodySha256, checks }: { id: string; body: string; bodySha256: string; checks: string[] }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [read, setRead] = useState(false);
  const [on, setOn] = useState<boolean[]>(checks.map(() => false));
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const check = () => { const e = box.current; if (e && e.scrollTop + e.clientHeight >= e.scrollHeight - 24) setRead(true); };
  useEffect(check, []);
  const ready = read && on.every(Boolean) && name.trim().length >= 2;

  return (
    <div className="space-y-4">
      <div ref={box} onScroll={check} tabIndex={0} role="region" aria-label="契約書の全文" data-part="contract-body"
        className="max-h-[60vh] overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-slate-300 bg-white p-4 text-sm leading-relaxed">{body}</div>
      <p className={`text-sm font-bold ${read ? 'text-emerald-700' : 'text-slate-600'}`} role="status">{read ? '最後まで表示しました' : '契約書を最後まで読むと、下のチェックができるようになります'}</p>
      <fieldset disabled={!read || pending} className={`space-y-3 ${read ? '' : 'opacity-50'}`}>
        <legend className="mb-2 font-bold">大事な点の確認</legend>
        {checks.map((c, i) => (
          <label key={c} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={on[i]} onChange={(e) => setOn(on.map((v, k) => (k === i ? e.target.checked : v)))} />
            <span>{c}</span>
          </label>
        ))}
        <label className="block">
          <span className="label">お名前（氏名。会社の場合は代表者または担当者の氏名）</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} placeholder="例：山田 太郎" />
        </label>
      </fieldset>
      <p className="text-xs text-slate-500">同意すると、お名前・日時・IPアドレス・お使いの端末の情報を、契約の記録として保存します。</p>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-red-700">{error}</p>}
      <button type="button" className="btn-primary w-full" disabled={!ready || pending}
        onClick={() => start(async () => {
          setError(null);
          const r = await agreeContract(id, { typedName: name, checks, bodySha256 }).catch(() => ({ error: '通信できませんでした。もう一度お試しください。' }));
          if (r.error) setError(r.error); else router.refresh();
        })}>{pending ? '記録しています…' : '上記の内容で契約に同意します'}</button>
    </div>
  );
}
