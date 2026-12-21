'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { startEscrowContract } from '@/app/contracts/actions';

export function StartEscrowContract({ escrowId, label }: { escrowId: string; label: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div>
      <button type="button" className="btn-primary" disabled={pending} onClick={() => start(async () => {
        const r = await startEscrowContract(escrowId).catch(() => ({ error: '通信できませんでした。もう一度お試しください。' }));
        if ('error' in r) setError(r.error); else router.push(`/contracts/${r.id}`);
      })}>{pending ? '作成しています…' : label}</button>
      {error && <p role="alert" className="mt-2 text-sm font-bold text-red-700">{error}</p>}
    </div>
  );
}
