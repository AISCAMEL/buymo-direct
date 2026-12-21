import { createClient } from '@/lib/supabase/server';
import { formatYen, formatDate } from '@/lib/format';
import { adminCancelEscrow, adminConfirmBankTransfer, adminDisputeEscrow, adminResolveDispute } from '@/app/admin/actions';
import { escrowBuyerTotal } from '@/lib/escrow-total';
import { ESCROW_STEPS } from '@/lib/constants';
import { EscrowTimeline } from '@/components/EscrowTimeline';
import { loadEscrowEventsBulk } from '@/lib/escrow-events-data';
import type { EscrowTransaction } from '@/lib/types';

export const dynamic = 'force-dynamic';

const STATUS_LABEL: Record<string, string> = {
  ...Object.fromEntries(ESCROW_STEPS.map((s) => [s.key, s.label])),
  cancelled: 'キャンセル',
  disputed: '係争中',
};

const PAY_LABEL: Record<string, string> = { cash: '銀行振込', credit: 'カード', loan: 'ローン' };

export default async function AdminEscrowPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error: notice } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from('escrow_transactions')
    .select('*, listings(title, maker, model), buyer:profiles!escrow_transactions_buyer_id_fkey(display_name), seller:profiles!escrow_transactions_seller_id_fkey(display_name)')
    .order('updated_at', { ascending: false });
  const txs = (data ?? []) as (EscrowTransaction & any)[];
  const eventsByTx = await loadEscrowEventsBulk(txs.map((t) => t.id));

  return (
    <div>
      <h1 className="mb-4 text-xl font-black">取引監視（{txs.length}）</h1>
      {notice && <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-bold text-amber-900">{notice}</p>}
      {txs.length === 0 ? (
        <p className="card p-8 text-center text-sm text-slate-500">取引はありません。</p>
      ) : (
        <ul className="space-y-2">
          {txs.map((t) => {
            const total = escrowBuyerTotal(t);
            const terminal = t.status === 'completed' || t.status === 'cancelled';
            return (
              <li key={t.id} className="card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold">{t.listings?.title ?? '車両'}</p>
                    <p className="text-sm text-slate-600">
                      {t.listings?.maker} {t.listings?.model} ・ 合計 {formatYen(total)}
                      {t.payment_method ? ` ・ ${PAY_LABEL[t.payment_method] ?? t.payment_method}` : ''}
                    </p>
                    <p className="text-xs text-slate-500">
                      車両 {formatYen(t.amount)} ・ エスクロー手数料（買主負担）{formatYen(t.escrow_fee)} ・ 同（売主負担）{formatYen((t as any).seller_fee ?? 0)} ・ 売主受取 {formatYen(Math.max(0, t.amount - ((t as any).seller_fee ?? 0)))}
                    </p>
                    <p className="text-xs text-slate-400">
                      買主 {t.buyer?.display_name ?? '—'} / 売主 {t.seller?.display_name ?? '—'} ・ 更新 {formatDate(t.updated_at)}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className={`badge ${t.status === 'disputed' ? 'bg-red-100 text-red-700' : 'bg-navy-50 text-navy-600'}`}>
                      {STATUS_LABEL[t.status] ?? t.status}
                    </span>
                    {t.payment_method !== 'credit' && t.status === 'initiated' && t.transfer_reported_at && (
                      <form action={adminConfirmBankTransfer.bind(null, t.id)}>
                        <button className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-black text-white hover:bg-emerald-700">
                          {formatYen(total)} の入金を確認して保全する
                        </button>
                      </form>
                    )}
                    {!terminal && (
                      <div className="flex gap-1">
                        {t.status !== 'disputed' && (
                          <form action={adminDisputeEscrow.bind(null, t.id)}>
                            <button className="rounded-md border border-red-300 px-2 py-1 text-xs font-bold text-red-700">係争にする</button>
                          </form>
                        )}
                        {t.status === 'disputed' && (
                          <form action={adminResolveDispute.bind(null, t.id)}>
                            <button className="rounded-md border border-emerald-300 px-2 py-1 text-xs font-bold text-emerald-700">係争解除</button>
                          </form>
                        )}
                        <form action={adminCancelEscrow.bind(null, t.id)}>
                          <button className="rounded-md border border-slate-300 px-2 py-1 text-xs font-bold text-slate-600">キャンセル</button>
                        </form>
                      </div>
                    )}
                  </div>
                </div>
                {t.status !== 'cancelled' && (
                  <details className="mt-3 border-t border-slate-100 pt-3">
                    <summary className="cursor-pointer text-xs font-bold text-navy-600">
                      進捗タイムライン / 本部から報告する（{(eventsByTx[t.id] ?? []).length}）
                    </summary>
                    <div className="mt-2">
                      <EscrowTimeline escrowId={t.id} events={eventsByTx[t.id] ?? []} viewerRole="admin" />
                    </div>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
