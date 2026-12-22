'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Pencil, EyeOff, RotateCcw, Trash2 } from 'lucide-react';
import { setListingStatus, deleteListing } from '@/app/listings/[id]/actions';
import type { ListingStatus } from '@/lib/types';

export function OwnerListingControls({
  listingId,
  status,
  compact = false,
}: {
  listingId: string;
  status: ListingStatus;
  compact?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = (action: () => Promise<{ error: string | null }>) => {
    setError(null);
    startTransition(async () => {
      const res = await action();
      if (res?.error) setError(res.error);
    });
  };

  const toggle = () => {
    const next: ListingStatus = status === 'active' ? 'closed' : 'active';
    run(() => setListingStatus(listingId, next));
  };

  const remove = () => {
    if (!confirm('この出品を削除します。この車の会話もすべて消えます。よろしいですか？')) return;
    run(() => deleteListing(listingId));
  };

  // reserved / sold は状態変更不可（取引が進行中・完了のため）。
  // draft は AI出品チェックで本部確認中。公開に戻すのは本部（出品者は編集して直す）。
  const lockedStatus = status === 'reserved' || status === 'sold' || status === 'draft';

  return (
    <div className={compact ? 'flex flex-wrap gap-2' : 'grid gap-2'}>
      {status !== 'reserved' && status !== 'sold' && (
        <Link href={`/listings/${listingId}/edit`} className="btn-outline">
          <Pencil className="h-4 w-4" /> 編集
        </Link>
      )}

      {!lockedStatus && (
        <button onClick={toggle} disabled={pending} className="btn-outline">
          {status === 'active' ? (
            <><EyeOff className="h-4 w-4" /> 取り下げ</>
          ) : (
            <><RotateCcw className="h-4 w-4" /> 再出品</>
          )}
        </button>
      )}

      <button onClick={remove} disabled={pending} className="btn-outline text-red-600">
        <Trash2 className="h-4 w-4" /> 削除
      </button>

      {error && <p role="alert" className="w-full rounded-lg bg-red-50 p-2 text-xs font-bold text-red-700">{error}</p>}
    </div>
  );
}
