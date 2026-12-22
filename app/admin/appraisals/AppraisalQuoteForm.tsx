'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { YenInput } from '@/components/YenInput';
import { parseQuote, QUOTE_FIELDS } from '@/lib/hq-pricing';
import { quoteAppraisal } from './actions';

type Defaults = { market: number; direct: number; low: number; high: number; guarantee: number } | null;

/** 本部の提示フォーム。1円単位で入力でき、保存できないときは理由を画面に出す。 */
export function AppraisalQuoteForm({ id, defaults: d, comment, quoted }: { id: string; defaults: Defaults; comment: string; quoted: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const initial: Record<string, number | undefined> = {
    hq_market: d?.market, hq_direct: d?.direct, price_low: d?.low, price_high: d?.high, hq_guarantee: d?.guarantee,
  };

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fd = new FormData(e.currentTarget);
    const p = parseQuote((k) => fd.get(k));
    if (!p.ok) { setMsg({ ok: false, text: p.error }); return; }
    setBusy(true);
    setMsg(null);
    try {
      const r = await quoteAppraisal(fd);
      setMsg(r.ok ? { ok: true, text: 'お客さまに提示しました' } : { ok: false, text: r.error ?? '保存できませんでした' });
      if (r.ok) router.refresh();
    } catch {
      setMsg({ ok: false, text: '通信に失敗しました。提示できたか、画面を再読み込みして確認してください' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-3 grid gap-2 border-t border-navy-100 pt-3 sm:grid-cols-5">
      <input type="hidden" name="id" value={id} />
      {QUOTE_FIELDS.map((f) => (
        <label key={f.name} className="block">
          <span className="block text-xs font-bold text-slate-500">{f.label}{f.required ? ' *' : ''}</span>
          <YenInput name={f.name} min={f.min} required={f.required} defaultValue={initial[f.name]} className="input h-9 w-full text-sm" />
        </label>
      ))}
      <label className="block sm:col-span-5">
        <span className="block text-xs font-bold text-slate-500">お客さまへのコメント（任意）</span>
        <textarea name="hq_comment" rows={2} defaultValue={comment} placeholder="例：記録簿あり・ワンオーナーのため、AI査定より上げてご提示します。" className="input w-full text-sm" />
      </label>
      <div className="flex flex-wrap items-center gap-2 sm:col-span-5">
        <button type="submit" disabled={busy} className="btn-accent h-9 px-4 text-sm disabled:opacity-60">{busy ? '保存中…' : quoted ? '提示し直す' : 'この内容でお客さまに提示する'}</button>
        <span className="text-xs text-slate-400">初期値は ②（なければ①）。提示すると「査定完了」になり、LINE・マイページのお知らせ・メールで届きます。</span>
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={`w-full text-sm font-bold ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg.text}</p>}
      </div>
    </form>
  );
}
