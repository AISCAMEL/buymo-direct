import Link from 'next/link';
import type { createClient } from '@/lib/supabase/server';
import { formatDateTime } from '@/lib/format';
import { isPipelineLead, normalizeLead, stageTitle, trackOf, SIDE_LABEL } from '@/lib/lead-pipeline';

const TRACK = { listing: '掲載店', franchise: 'FC加盟店', dealer: '加盟店希望' } as const;
type Row = { id: string; name: string | null; message: string | null; business_type_wish: string | null; source: string | null; created_at: string };

/** 掲載店・加盟店の申込（dealer_leads）の新着。対応は /admin/leads で行うので、ここは見るだけ。 */
export async function DealerLeadsNotice({ supabase }: { supabase: Awaited<ReturnType<typeof createClient>> }) {
  const { data, error } = await supabase.from('dealer_leads').select('*').order('created_at', { ascending: false }).limit(50);
  const rows = ((data ?? []) as Row[]).filter((r) => isPipelineLead(r.business_type_wish, r.source)).slice(0, 5);
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 text-sm" data-part="dealer-leads-notice">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">掲載店・加盟店の申込（新しい順に5件まで）</h2>
        <Link href="/admin/leads" className="font-bold text-teal-700 underline">すべて見る・対応する</Link>
      </div>
      <p className="mt-1 text-xs text-slate-500">掲載店募集（/for-shops）・FC加盟店募集（/fc、/lp/fc）などのフォームから届いた申込です。</p>
      {error ? <p className="mt-2 font-bold text-red-700">申込を読み込めませんでした。「すべて見る」から確認してください。</p>
        : rows.length === 0 ? <p className="mt-2 text-slate-500">申込はまだありません。</p> : (
          <ul className="mt-2 divide-y">
            {rows.map((r) => {
              const l = normalizeLead(r as unknown as Record<string, unknown>);
              const company = r.message?.match(/^会社名・屋号: (.+)$/m)?.[1];
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold">{TRACK[trackOf(r.business_type_wish, r.source)]}</span>
                  <span className="font-bold">{company || r.name || '（名前なし）'}</span>
                  {company && r.name && <span className="text-slate-600">{r.name}</span>}
                  <span className="text-xs text-slate-600">{l.side_state ? SIDE_LABEL[l.side_state] : stageTitle(l.stage)}</span>
                  <span className="ml-auto text-xs text-slate-500">{formatDateTime(r.created_at)}</span>
                </li>
              );
            })}
          </ul>
        )}
    </section>
  );
}
