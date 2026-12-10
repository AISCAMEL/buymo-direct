import { requireAdmin } from '@/lib/admin';
import { getMigrationsStatus, type MigrationState } from '@/lib/migrations';
import { AdminMigrationsApply } from '@/components/AdminMigrationsApply';
import { Database, AlertTriangle } from 'lucide-react';

export const dynamic = 'force-dynamic';

const LABEL: Record<MigrationState, string> = {
  applied: '適用済み',
  verified: '適用済み（中身を確認して記録）',
  baseline: '適用済み（記録開始前）',
  baseline_unrecorded: '記録開始前（次回、記録だけ）',
  pending: '未適用',
};

export default async function AdminMigrationsPage() {
  await requireAdmin();
  const s = await getMigrationsStatus();
  const pending = s.items.filter((i) => i.state === 'pending');
  const done = s.items.filter((i) => i.state !== 'pending').reverse();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black"><Database className="h-6 w-6 text-accent-600" /> データベースの更新（マイグレーション）</h1>
        <p className="text-sm text-slate-500">
          supabase/migrations の SQL が、本番のデータベースに入っているかを確認し、未適用の分だけを名前の順に適用します。
          本番へのデプロイのたびに自動で適用されます（このボタンは、デプロイ時に適用できなかったとき用）。
          記録は schema_migrations、実行の履歴は schema_migration_log に残ります。
        </p>
      </div>

      {!s.canApply && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            適用に使うデータベースの接続（Vercel の環境変数 <span className="font-mono font-bold">SUPABASE_DB_URL</span>）が未設定です。
            いまは状態の確認だけできます。設定方法：Supabase の Project Settings → Database → Connection string の「Session pooler」の URI
            （パスワード入り）を、Vercel の buymo-direct → Settings → Environment Variables に Production で登録し、再デプロイしてください。
          </p>
        </div>
      )}
      {s.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 font-mono text-xs text-red-800">{s.error}</div>
      )}

      <div className="card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            全 {s.total} 本／<b>未適用 {pending.length} 本</b>
            {s.changed.length > 0 && <span className="ml-2 text-red-700">適用後に書き換えられたファイル {s.changed.length} 本</span>}
            <span className="ml-2 text-xs text-slate-500">（確認方法：{s.source === 'postgres' ? 'データベースに直接' : s.source === 'rest' ? 'API経由' : '確認できません'}・記録の表 {s.tracking ? 'あり' : 'まだなし'}）</span>
          </div>
          <AdminMigrationsApply pending={pending.length} canApply={s.canApply} />
        </div>
        {pending.length > 0 && (
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-500"><tr><th className="py-1">未適用のファイル</th><th>中身の確認</th></tr></thead>
            <tbody>
              {pending.map((p) => (
                <tr key={p.name} className="border-t border-slate-100">
                  <td className="py-1.5 font-mono text-xs">{p.name}</td>
                  <td className="text-xs">{p.present === true ? '中身は既にあります（適用時は記録だけ）' : p.present === false ? `未反映：${(p.missing ?? []).join('、')}` : '確認項目なし'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card p-5">
        <h2 className="mb-2 text-base font-black text-navy-800">適用済み（新しい順）</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-500"><tr><th className="py-1">ファイル</th><th>状態</th><th>日時</th><th>適用者</th></tr></thead>
            <tbody>
              {done.map((i) => (
                <tr key={i.name} className="border-t border-slate-100">
                  <td className="py-1.5 font-mono text-xs">{i.name}{i.changed && <span className="ml-1 text-red-700">（記録後に変更あり）</span>}</td>
                  <td className="text-xs">{LABEL[i.state]}</td>
                  <td className="whitespace-nowrap text-xs">{i.applied_at ? new Date(i.applied_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }) : '—'}</td>
                  <td className="font-mono text-xs">{i.applied_by ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
