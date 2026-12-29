import Link from 'next/link';
import { createServiceClient } from '@/lib/supabase/service';
import { LISTING_LABEL, OMAKASE_COLS, omakaseCar, omakaseListingId, omakaseUserId, type OmakaseApp } from '@/lib/omakase';
import { listingsOfApps } from '@/lib/omakase-db';
import { statusLabel } from '@/lib/ops-core/types';
import type { Lead } from '@/lib/leads/types';

/** 受付の詳細から、おまかせ出品の申込・会員・出品へ進む */
export async function OmakaseLinks({ lead }: { lead: Lead }) {
  const ids = [...new Set(lead.refs.filter((r) => r.table === 'ops_applications' && r.id).map((r) => r.id as string))];
  if (!ids.length) return null;
  const db = createServiceClient();
  const { data } = await db.from('ops_applications').select(OMAKASE_COLS).eq('kind', 'omakase').in('id', ids);
  const apps = (data ?? []) as unknown as OmakaseApp[];
  if (!apps.length) return null;
  const listings = await listingsOfApps(apps, db).catch(() => new Map());
  return (
    <section className="rounded-lg border border-sky-200 bg-sky-50 p-4" data-part="omakase-links">
      <h2 className="mb-2 font-bold">おまかせ出品</h2>
      <ul className="space-y-3">
        {apps.map((a) => {
          const l = listings.get(omakaseListingId(a) ?? '');
          return (
            <li key={a.id} className="space-y-1">
              <p><b>No.{a.no}</b>　{omakaseCar(a)}　{statusLabel('omakase', a.status)}</p>
              <p className="text-xs text-slate-600">会員：{omakaseUserId(a) ? '紐付け済み' : '未紐付け'}　出品：{l ? <Link href={`/listings/${l.id}`} className="text-teal-700 underline">{l.title}（{LISTING_LABEL[l.status as keyof typeof LISTING_LABEL]}）</Link> : 'なし'}</p>
              <Link href={`/admin/omakase/${a.id}`} className="btn-outline inline-flex text-sm">進捗・会員・出品の画面を開く</Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
