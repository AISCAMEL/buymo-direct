import Link from 'next/link';
import { createServiceClient } from '@/lib/supabase/service';
import type { Job, Lead } from '@/lib/leads/types';
import { sourceIds, vehicleDetails, type DbRow, type VehicleDetail } from '@/lib/leads/vehicle-detail';
import { fmt } from './labels';

/** 申込時に入力された全項目と写真（読み取りだけ）。管理者の確認は呼び出し元のページで済ませる */
export async function VehicleDetailCard({ lead, jobs }: { lead: Lead; jobs: Job[] }) {
  const rows = new Map<string, DbRow>();
  const failed = new Set<string>();
  await Promise.all(Object.entries(sourceIds(lead.refs)).map(async ([table, ids]) => {
    if (!ids.length) return;
    try {
      const { data, error } = await createServiceClient().from(table).select('*').in('id', ids);
      if (error) throw new Error(error.message);
      for (const r of (data ?? []) as DbRow[]) rows.set(`${table}:${String(r.id)}`, r);
    } catch (e) {
      failed.add(table);
      console.error('[inquiries] 車両詳細の読み込みに失敗:', table, e instanceof Error ? e.message : e);
    }
  }));
  return <VehicleDetailView title={lead.kind === 'contact' ? '申込内容' : '車両詳細'} items={vehicleDetails(lead, jobs, rows, failed)} />;
}

export function VehicleDetailView({ title, items }: { title: string; items: VehicleDetail[] }) {
  return (
    <section className="space-y-4 rounded-lg border bg-white p-4" data-part="vehicle-detail">
      <h2 className="font-bold">{title}<span className="ml-2 text-xs font-normal text-slate-500">申込時に入力された内容です</span></h2>
      {items.length === 0 && <p className="text-slate-600">受付時の入力内容がこのサイトに残っていません。案件ボードをご確認ください。</p>}
      {items.map((d) => (
        <div key={d.key} className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span>{fmt(d.at)}　{d.entry}</span>
            {d.link && <Link href={d.link.href} className="inline-flex min-h-11 items-center text-teal-700 underline">{d.link.label}</Link>}
          </div>
          {d.note && <p className="rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">{d.note}</p>}
          {d.rows.length > 0 && (
            <dl className="grid gap-x-6 sm:grid-cols-2">
              {d.rows.map((r, i) => (
                <div key={`${r.label}-${i}`} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-3 border-b border-slate-100 py-1.5">
                  <dt className="text-slate-500">{r.label}</dt>
                  <dd className={r.value === null ? 'text-slate-500' : 'whitespace-pre-wrap break-words font-bold text-slate-800'}>{r.value ?? '未入力'}</dd>
                </div>
              ))}
            </dl>
          )}
          <div>
            <h3 className="text-slate-500">写真{d.photos?.length ? `（${d.photos.length}枚・押すと大きく表示）` : ''}</h3>
            {d.photos?.length ? (
              <div className="mt-1 flex flex-wrap gap-2">
                {d.photos.map((p, i) => (
                  <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className="block w-28">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt={p.caption ?? `写真${i + 1}`} loading="lazy" className="h-24 w-28 rounded-lg border border-slate-200 object-cover" />
                    {p.caption && <span className="block truncate text-xs text-slate-600">{p.caption}</span>}
                  </a>
                ))}
              </div>
            ) : <p className="text-slate-500">{d.photos ? '未入力（写真なし）' : '写真の記録はありません'}</p>}
          </div>
        </div>
      ))}
    </section>
  );
}
