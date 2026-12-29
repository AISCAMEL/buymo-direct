import Link from 'next/link';
import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { PendingSubmitButton } from '@/components/admin/PendingSubmitButton';
import { parseInquiryResult } from '@/lib/leads/admin-result';
import { LISTING_LABEL, OMAKASE_COLS, omakaseCar, omakaseListingId, omakaseUserId, type OmakaseApp } from '@/lib/omakase';
import { listingsOfApps } from '@/lib/omakase-db';
import { liveAllowed } from '@/lib/ops-core/env';
import { STATUS_FLOW, statusLabel } from '@/lib/ops-core/types';
import { fmt } from '../inquiries/labels';
import { backfillOmakase } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'おまかせ出品の管理', robots: { index: false, follow: false } };

export default async function AdminOmakasePage({ searchParams }: { searchParams: Promise<{ r?: string; s?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const result = parseInquiryResult(sp.r);
  if (!liveAllowed()) return <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">この環境では本番データを表示・操作しません。</p>;
  const db = createServiceClient();
  const { data, error } = await db.from('ops_applications').select(OMAKASE_COLS).eq('kind', 'omakase').order('created_at', { ascending: false }).limit(300);
  const all = (data ?? []) as unknown as OmakaseApp[];
  const flow = STATUS_FLOW.omakase;
  const status = flow.find((f) => f.key === sp.s)?.key ?? null;
  const apps = all.filter((a) => !status || a.status === status);
  const listings = await listingsOfApps(apps, db).catch(() => new Map());
  const unlinked = all.filter((a) => !omakaseUserId(a)).length;

  return (
    <div className="space-y-4 text-sm">
      <div>
        <h1 className="text-xl font-bold">おまかせ出品（{all.length}）</h1>
        <p className="mt-1 text-slate-600">申込・会員・受付番号・出品をまとめて確認できます。状態を変えると、お客様のマイページと申込状況にも反映されます。</p>
      </div>
      {result && <p role="status" className={`rounded-lg border p-3 ${result.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`}>{result.msg}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">申込を読み込めませんでした（{error.message}）</p>}
      <nav className="flex flex-wrap gap-1.5" aria-label="状態で絞り込む">
        {[{ key: null, label: 'すべて' }, ...flow].map((f) => (
          <Link key={f.key ?? 'all'} href={f.key ? `/admin/omakase?s=${f.key}` : '/admin/omakase'} aria-current={status === f.key ? 'page' : undefined}
            className={`rounded-full px-3 py-1.5 text-xs font-bold ${status === f.key ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700'}`}>
            {f.label} {f.key ? all.filter((a) => a.status === f.key).length : all.length}
          </Link>
        ))}
      </nav>
      {unlinked > 0 && (
        <form action={backfillOmakase} className="flex flex-wrap items-center gap-3 rounded-lg bg-amber-50 p-3 text-amber-900">
          <span>会員が紐付いていない申込が {unlinked}件あります。</span>
          <PendingSubmitButton className="rounded border border-amber-400 bg-white px-3 py-1.5 text-xs font-bold" pendingText="照合しています…">同じメールの会員をまとめて紐付ける</PendingSubmitButton>
        </form>
      )}
      {!error && apps.length === 0 && <p className="text-slate-500">申込はありません。</p>}
      <ul className="space-y-2">
        {apps.map((a) => {
          const l = listings.get(omakaseListingId(a) ?? '');
          return (
            <li key={a.id}>
              <Link href={`/admin/omakase/${a.id}`} className="block rounded-lg border bg-white p-4 hover:bg-slate-50">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-500">No.{a.no}</span>
                  <span className="rounded bg-teal-50 px-2 py-0.5 text-xs font-bold text-teal-800">{statusLabel('omakase', a.status)}</span>
                  <span className="font-bold">{a.name} 様</span><span>{omakaseCar(a)}</span>
                  <span className="ml-auto text-xs text-slate-500">{fmt(a.created_at)}</span>
                </span>
                <span className="mt-1 block text-xs text-slate-500">会員：{omakaseUserId(a) ? '紐付け済み' : '未紐付け'}　出品：{l ? LISTING_LABEL[l.status as keyof typeof LISTING_LABEL] : 'なし'}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
