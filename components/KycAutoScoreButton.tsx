'use client';

import { useState } from 'react';
import { Info } from 'lucide-react';
import type { KycReferenceItem } from '@/lib/kyc-score';

/** 審査の参考情報を表示する（承認・差し戻しはしない）。 */
export function KycAutoScoreButton({ kycId }: { kycId: string }) {
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<KycReferenceItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/kyc/auto-score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kyc_id: kycId }),
      });
      const data = (await res.json().catch(() => ({}))) as { items?: KycReferenceItem[]; error?: string };
      if (!res.ok || !data.items) throw new Error(data.error);
      setItems(data.items);
    } catch {
      setError('参考情報を読み込めませんでした。もう一度お試しください。');
    } finally {
      setLoading(false);
    }
  }

  if (items) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
        <p className="text-xs font-bold text-slate-600">参考情報（承認するかどうかは、書類を見て決めてください）</p>
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          {items.map((i) => (
            <div key={i.label} className="flex justify-between gap-2">
              <dt className="text-slate-500">{i.label}</dt>
              <dd className={`font-bold ${i.caution ? 'text-amber-700' : 'text-slate-700'}`}>{i.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <button type="button" onClick={load} disabled={loading} className="btn-outline text-xs">
        <Info className="h-3.5 w-3.5" />
        {loading ? '読み込み中…' : '参考情報を見る'}
      </button>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
