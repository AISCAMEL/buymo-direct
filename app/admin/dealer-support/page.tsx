import { YenInput } from '@/components/YenInput';
import Link from 'next/link';
import { BulkDeleteBar, BulkPick } from '@/components/BulkDelete';
import { createServiceClient } from '@/lib/supabase/service';
import { getPricingConfig } from '@/lib/settings';
import { formatYen, formatDateTime } from '@/lib/format';
import { decideSupportRequest } from './actions';
import {
  KIND_LABEL, STATUS_LABEL, STATUS_CLS, ROUTE_LABEL, DECISIONS, expectedProfit, isMissingTable,
  type SupportRequest,
} from '@/lib/dealer-support';

export const dynamic = 'force-dynamic';

export default async function AdminDealerSupportPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const showAll = view === 'all';
  const svc = createServiceClient();
  const cfg = await getPricingConfig();

  let q = svc.from('dealer_support_requests').select('*, dealers(name)').order('created_at', { ascending: !showAll }).limit(200);
  if (!showAll) q = q.eq('status', 'pending');
  const { data, error } = await q;
  const notReady = isMissingTable(error);
  const rows = (data ?? []) as SupportRequest[];

  const { count: auctionOpen } = await svc.from('auction_listings').select('id', { count: 'exact', head: true }).eq('status', 'listed');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-black">加盟店サポート</h1>
        <p className="mt-1 text-sm text-slate-600">
          加盟店からの査定ジャッジ（営業時間内は即答）と立て替え申請（要審査）を処理します。オークション出品代行は{' '}
          <Link href="/admin/dealers" className="font-bold text-navy-500 hover:underline">加盟店管理</Link> から各店の出品を確認できます（出品中 {auctionOpen ?? 0} 台）。
        </p>
      </div>

      {notReady && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <b>データベースの設定が必要です。</b> Supabase の SQL Editor で
          <code className="mx-1 rounded bg-white px-1">supabase/migrations/20240800_dealer_support.sql</code>
          を実行すると使えるようになります。
        </div>
      )}

      <div className="flex gap-2 text-sm">
        <Link href="/admin/dealer-support" className={`rounded-full px-4 py-1.5 font-bold ${!showAll ? 'bg-navy-600 text-white' : 'border border-slate-200 bg-white text-slate-600'}`}>対応待ち</Link>
        <Link href="/admin/dealer-support?view=all" className={`rounded-full px-4 py-1.5 font-bold ${showAll ? 'bg-navy-600 text-white' : 'border border-slate-200 bg-white text-slate-600'}`}>すべて</Link>
      </div>

      {rows.length === 0 && !notReady ? (
        <div className="card p-8 text-center text-sm text-slate-500">{showAll ? 'まだ依頼はありません。' : '対応待ちはありません。'}</div>
      ) : (
        <ul className="space-y-3">
          <BulkDeleteBar tableKey="dealerSupport" total={rows.length} />
          {rows.map((r) => {
            const profit = expectedProfit(r);
            return (
              <li key={r.id} className="card p-4">
                <BulkPick id={r.id} />
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-500">
                      {KIND_LABEL[r.kind]} ・ No.{r.req_no} ・ {r.dealers?.name ?? '加盟店'} ・ {formatDateTime(r.created_at)}
                    </p>
                    <p className="font-black">{r.car_name}</p>
                    <p className="text-xs text-slate-500">
                      {[r.maker, r.model_year && `${r.model_year}年`, r.mileage != null && `${r.mileage.toLocaleString('ja-JP')}km`, r.sale_route && ROUTE_LABEL[r.sale_route]].filter(Boolean).join(' ・ ')}
                    </p>
                  </div>
                  <span className={`badge ${STATUS_CLS[r.status]}`}>{STATUS_LABEL[r.status]}</span>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-5">
                  <Item label={r.kind === 'judge' ? '加盟店の査定額' : '買取予定額'} value={r.self_price} />
                  <Item label="お客様の希望" value={r.customer_price} />
                  {r.kind === 'advance' && <Item label="立て替え希望" value={r.requested_amount} />}
                  <Item label="売り先の見込み" value={r.expected_sale} />
                  <div><dt className="text-xs text-slate-500">見込み粗利</dt>
                    <dd className={`font-bold ${profit != null && profit < 0 ? 'text-red-600' : ''}`}>{profit != null ? formatYen(profit) : '—'}</dd></div>
                </dl>
                {r.kind === 'advance' && profit != null && profit > 0 && (
                  <p className="mt-1 text-xs text-slate-500">承認した場合の本部手数料（利益の{Math.round(cfg.advanceCommissionRate * 100)}%）：約 {formatYen(Math.round(profit * cfg.advanceCommissionRate))}</p>
                )}
                {r.note && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-2 text-sm">{r.note}</p>}
                {r.attachment_url && (
                  <a href={r.attachment_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-bold text-navy-500 hover:underline">査定書を開く</a>
                )}
                {r.hq_comment && <p className="mt-2 text-sm text-navy-800"><b>本部の返答：</b>{r.hq_comment}{r.hq_amount != null && `（${formatYen(r.hq_amount)}）`}</p>}

                {r.status === 'pending' && (
                  <form action={decideSupportRequest.bind(null, r.id)} className="mt-3 grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-[auto_160px_1fr_auto] sm:items-end">
                    <div>
                      <label className="label">判断</label>
                      <select name="status" className="input" defaultValue={DECISIONS[r.kind][0]}>
                        {DECISIONS[r.kind].map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="label">{r.kind === 'judge' ? '修正後の金額' : '承認額'}（円）</label>
                      <YenInput name="hq_amount" placeholder={(r.kind === 'judge' ? r.self_price : r.requested_amount)?.toLocaleString('ja-JP') ?? ''} />
                    </div>
                    <div>
                      <label className="label">加盟店へのひとこと</label>
                      <input name="hq_comment" className="input" placeholder={r.kind === 'judge' ? '例）修復歴ありなら5万円下げて' : '例）引き取り後に車検証の写しを送ってください'} />
                    </div>
                    <button className="btn-accent">返答する</button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Item({ label, value }: { label: string; value: number | null }) {
  return (
    <div><dt className="text-xs text-slate-500">{label}</dt><dd className="font-bold">{value != null ? formatYen(value) : '—'}</dd></div>
  );
}
