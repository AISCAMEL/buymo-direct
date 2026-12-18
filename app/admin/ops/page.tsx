import Link from 'next/link';
import { requireAdmin } from '@/lib/admin';
import { OpsConsole } from '@/components/ops-core/OpsConsole';
import { liveAllowed } from '@/lib/ops-core/live';
import { SupabaseCoreStore } from '@/lib/ops-core/supabase-store';

export const dynamic = 'force-dynamic';

export default async function AdminOpsPage() {
  await requireAdmin();
  const allowed = liveAllowed();
  const ready = allowed ? await new SupabaseCoreStore().ready() : false;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">運営（申込・区分・台帳・契約・口コミ・会計）</h1>
        <p className="mt-1 text-sm text-slate-600">買取査定・おまかせ出品の申込から、事業者区分、問い合わせ課金台帳、契約、口コミ、会計の書き出しまでをここで扱います。</p>
      </div>
      {!allowed ? (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">この環境では本番データを表示・操作しません。動きは<Link href="/sandbox" className="mx-1 font-semibold underline">テストモード</Link>で確認できます。</p>
      ) : !ready ? (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">運営データの表がまだ用意されていません。<Link href="/admin/migrations" className="mx-1 font-semibold underline">データベースの更新</Link>を確認してください。</p>
      ) : <OpsConsole mode="live" />}
    </div>
  );
}
