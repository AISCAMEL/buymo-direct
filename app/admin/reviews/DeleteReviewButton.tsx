'use client';

import { adminDeleteReview } from './actions';

export function DeleteReviewButton({ id }: { id: string }) {
  return (
    <form
      action={adminDeleteReview.bind(null, id)}
      onSubmit={(e) => { if (!confirm('この評価を削除します。元に戻せません。よろしいですか？')) e.preventDefault(); }}
    >
      <button className="rounded-md border border-red-300 px-2 py-1 text-xs font-bold text-red-600 hover:bg-red-50">削除</button>
    </form>
  );
}
