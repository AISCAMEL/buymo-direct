'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

type Result = { ok: boolean; applied: string[]; verified: string[]; baselined: number; failed?: { name: string; error: string }; error?: string };

/** 「未適用分を適用」ボタン（/admin/migrations） */
export function AdminMigrationsApply({ pending, canApply }: { pending: number; canApply: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  async function run() {
    if (!confirm(`未適用のマイグレーション ${pending} 本を、名前の順に適用します。よろしいですか？`)) return;
    setBusy(true); setRes(null);
    try {
      const r = await fetch('/api/admin/migrations', { method: 'POST' });
      setRes(await r.json());
      router.refresh();
    } catch (e) {
      setRes({ ok: false, applied: [], verified: [], baselined: 0, error: e instanceof Error ? e.message : '通信に失敗しました' });
    } finally { setBusy(false); }
  }
  return (
    <div className="space-y-2">
      <button type="button" className="btn btn-primary" onClick={run} disabled={busy || !canApply || pending === 0}>
        {busy ? '適用しています…' : pending === 0 ? '未適用はありません' : `未適用分を適用（${pending} 本）`}
      </button>
      {res && (
        <div className={`rounded-xl border p-3 text-sm ${res.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`}>
          {res.ok ? '完了しました。' : '止まりました。'}
          適用 {res.applied.length} 本／確認済み {res.verified.length} 本／記録のみ（baseline）{res.baselined} 本
          {res.failed && <p className="mt-1 font-mono text-xs">失敗：{res.failed.name}：{res.failed.error}</p>}
          {res.error && <p className="mt-1 font-mono text-xs">{res.error}</p>}
        </div>
      )}
    </div>
  );
}
