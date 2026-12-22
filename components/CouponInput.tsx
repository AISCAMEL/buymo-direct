'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Tag, CheckCircle2, Loader2 } from 'lucide-react';
import { applyEscrowCoupon, removeEscrowCoupon } from '@/app/escrow/actions';
import { formatYen } from '@/lib/format';

/** クーポンの適用・取り外し。割引額の計算と使用済みの確認はサーバー側で行い、内訳に反映する。 */
export function CouponInput({ escrowId, discount, disabled }: { escrowId: string; discount: number; disabled?: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, startTransition] = useTransition();

  function run(fn: () => Promise<{ error: string | null }>) {
    setError(null);
    startTransition(async () => {
      const r = await fn();
      if (r.error) setError(r.error);
      else setCode('');
      router.refresh();
    });
  }

  if (discount > 0) {
    return (
      <div className="space-y-1">
        <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="flex-1">クーポン適用中：{formatYen(discount)} 割引</span>
          {!disabled && (
            <button type="button" disabled={loading} onClick={() => run(() => removeEscrowCoupon(escrowId))} className="text-xs underline">
              外す
            </button>
          )}
        </div>
        {error && <p className="text-xs text-red-500">{error}</p>}
      </div>
    );
  }

  const apply = () => { if (code.trim() && !loading) run(() => applyEscrowCoupon(escrowId, code)); };
  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Tag className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={code}
            disabled={disabled}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            className="input pl-9 uppercase tracking-wider"
            placeholder="クーポンコード"
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } }}
          />
        </div>
        <button type="button" onClick={apply} disabled={disabled || loading || !code.trim()} className="btn-outline shrink-0">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : '適用'}
        </button>
      </div>
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}
