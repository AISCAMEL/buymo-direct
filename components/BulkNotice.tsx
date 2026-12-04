'use client';

import { useSearchParams } from 'next/navigation';
import { BULK_MSG } from '@/lib/bulk-delete';

/** まとめて削除の結果をURLから読んで表示 */
export function BulkNotice({ label }: { label: string }) {
  const sp = useSearchParams();
  const s = sp.get('bulk');
  if (!s) return null;
  if (s === 'done') return <p className="rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800">{sp.get('n') ?? 0}件の{label}を削除しました。</p>;
  if (BULK_MSG[s]) return <p className="rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{BULK_MSG[s]}</p>;
  return null;
}
