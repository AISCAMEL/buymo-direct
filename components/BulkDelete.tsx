// 本部の一覧画面で「チェックして削除」「表示中をすべて削除」するための部品。
// 行ごとのチェックは、離れた場所にあるフォーム（form属性）に属する。行の中に別のフォームがあっても使える。
import { bulkDelete } from '@/app/admin/bulk-actions';
import { Suspense } from 'react';
import { BULK_TABLES } from '@/lib/bulk-delete';
import { BulkNotice } from '@/components/BulkNotice';

export function BulkPick({ id, formId = 'bulk-del' }: { id: string; formId?: string }) {
  return (
    <label className="mb-2 inline-flex w-fit cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-500">
      <input type="hidden" form={formId} name="all_ids" value={id} />
      <input type="checkbox" form={formId} name="ids" value={id} className="h-4 w-4" />
      選択
    </label>
  );
}

export function BulkDeleteBar({ tableKey, total, formId = 'bulk-del' }: { tableKey: string; total: number; formId?: string }) {
  const t = BULK_TABLES[tableKey];
  if (!t || total === 0) return null;
  return (
    <div className="space-y-2">
      <Suspense fallback={null}><BulkNotice label={t.label} /></Suspense>
      <details className="rounded-xl border border-red-200 bg-red-50/60 p-3">
        <summary className="cursor-pointer text-sm font-bold text-red-800">まとめて削除する（各行の「選択」にチェック）</summary>
        <form id={formId} action={bulkDelete} className="mt-3 flex flex-wrap items-center gap-2">
          <input type="hidden" name="table" value={tableKey} />
          <label htmlFor={`${formId}-c`} className="text-sm font-bold">確認のため「削除する」と入力</label>
          <input id={`${formId}-c`} name="confirm" className="input w-36" autoComplete="off" />
          <button name="mode" value="checked" className="rounded-lg bg-red-600 px-3 py-2 text-sm font-bold text-white hover:bg-red-700">チェックしたものを削除</button>
          <button name="mode" value="all" className="rounded-lg border-2 border-red-600 bg-white px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-100">表示中の{total}件をすべて削除</button>
          <p className="w-full text-xs text-red-700">削除すると元に戻せません。だれが削除したかは監査ログに残ります。</p>
        </form>
      </details>
    </div>
  );
}
