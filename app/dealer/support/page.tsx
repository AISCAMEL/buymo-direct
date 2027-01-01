import { YenInput } from '@/components/YenInput';
import Link from 'next/link';
import { ClipboardCheck, Wallet, Gavel, ArrowRight } from 'lucide-react';
import { requireDealer } from '@/lib/dealer';
import { createServiceClient } from '@/lib/supabase/service';
import { getPricingConfig } from '@/lib/settings';
import { formatYen, formatDateTime } from '@/lib/format';
import { OPERATOR } from '@/lib/operator';
import { SupportAttachInput } from '@/components/SupportAttachInput';
import { createSupportRequest, withdrawSupportRequest } from './actions';
import { getDealerAcademy, isLocked } from '@/lib/academy-server';
import {
  KIND_LABEL, STATUS_LABEL, STATUS_CLS, ROUTE_LABEL, expectedProfit, isMissingTable,
  type SupportRequest,
} from '@/lib/dealer-support';

export const dynamic = 'force-dynamic';

type Tab = 'judge' | 'advance' | 'auction';
const TABS: { key: Tab; label: string; icon: typeof ClipboardCheck }[] = [
  { key: 'judge', label: '査定ジャッジ', icon: ClipboardCheck },
  { key: 'advance', label: '立て替え申請', icon: Wallet },
  { key: 'auction', label: 'オークション代行', icon: Gavel },
];

export default async function DealerSupportPage({ searchParams }: { searchParams: Promise<{ tab?: string; sent?: string; error?: string }> }) {
  const sp = await searchParams;
  const tab: Tab = sp.tab === 'advance' || sp.tab === 'auction' ? sp.tab : 'judge';
  const { dealer } = await requireDealer();
  const svc = createServiceClient();
  const cfg = await getPricingConfig();
  const advanceLocked = isLocked(await getDealerAcademy(dealer.dealerId), 2);

  const { data, error } = await svc
    .from('dealer_support_requests')
    .select('*')
    .eq('dealer_id', dealer.dealerId)
    .order('created_at', { ascending: false })
    .limit(100);
  const notReady = isMissingTable(error);
  const all = (data ?? []) as SupportRequest[];
  const list = all.filter((r) => r.kind === tab);
  const pct = (r: number) => `${Math.round(r * 1000) / 10}%`;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black">本部サポート</h1>
        <p className="mt-1 text-sm text-slate-600">
          迷ったら本部に聞いてください。査定は本部がジャッジし（営業時間内は即答）、買取資金は立て替え、売り先はオークション代行かBUYMOダイレクトを用意しています。
        </p>
        <p className="mt-1 text-sm text-slate-600">
          対応時間は{OPERATOR.dealerSupportHours}です。時間外は、画面右下の「加盟店ヘルプAI」（加盟店専用のチャットボット）をご利用ください。どうしても緊急の場合は、本部指定の電話番号へご連絡ください。
        </p>
      </div>

      <nav className="flex gap-2 overflow-x-auto">
        {TABS.map((t) => {
          const Icon = t.icon;
          const on = t.key === tab;
          return (
            <Link key={t.key} href={`/dealer/support?tab=${t.key}`}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold ${on ? 'bg-navy-600 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
              <Icon className="h-4 w-4" />{t.label}
            </Link>
          );
        })}
      </nav>

      {notReady && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          本部サポートは準備中です（本部でデータベースの設定が終わると使えます）。急ぎの場合はコミュニティか電話で本部に相談してください。
        </p>
      )}
      {sp.sent && <p className="rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800">本部に送りました。返答が来たらお知らせします。</p>}
      {sp.error === 'save' && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">送れませんでした。時間をおいてもう一度お試しください。</p>}
      {sp.error === 'locked' && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">立て替え申請は、アカデミーのステップ2を修了すると使えます。</p>}
      {sp.error === 'car' && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">車名を入力してください。</p>}

      {tab === 'judge' && (
        <section className="card space-y-4 p-5">
          <div>
            <h2 className="text-lg font-black">査定ジャッジを依頼する</h2>
            <ol className="mt-2 grid gap-2 text-sm text-slate-600 sm:grid-cols-3">
              <li className="rounded-lg bg-slate-50 p-3"><b className="text-navy-700">1.</b> ユーストカーハイパーで自分で査定</li>
              <li className="rounded-lg bg-slate-50 p-3"><b className="text-navy-700">2.</b> 査定額と査定書（画面の写真・PDF）を送る</li>
              <li className="rounded-lg bg-slate-50 p-3"><b className="text-navy-700">3.</b> 本部が「OK／金額を修正／見送り」で返答</li>
            </ol>
          </div>
          <form action={createSupportRequest} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="kind" value="judge" />
            <CarFields />
            <Money name="self_price" label="あなたの査定額（ユーストカーハイパー）" required />
            <Money name="customer_price" label="お客様の希望額" />
            <Route />
            <Money name="expected_sale" label="売り先での見込み額（わかれば）" />
            <div className="sm:col-span-2"><SupportAttachInput /></div>
            <Note placeholder="キズ・修復歴・装備、お客様の事情など" />
            <Submit label="本部にジャッジを依頼する" disabled={notReady} />
          </form>
        </section>
      )}

      {tab === 'advance' && (
        <section className="card space-y-4 p-5">
          <div>
            <h2 className="text-lg font-black">買取資金の立て替えを申請する（要審査）</h2>
            <p className="mt-1 text-sm text-slate-600">
              資金が足りないときは、本部が買取代金を立て替えます。審査があります。立て替えた車は、売れたときの<b>利益の{pct(cfg.advanceCommissionRate)}</b>が本部の手数料です（通常の車は{pct(cfg.dealCommissionRate)}）。
            </p>
          </div>
          <form action={createSupportRequest} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="kind" value="advance" />
            <CarFields />
            <Money name="self_price" label="買取予定額" required />
            <Money name="requested_amount" label="立て替えてほしい額" required />
            <Route />
            <Money name="expected_sale" label="売り先での見込み額" required />
            <div className="sm:col-span-2"><SupportAttachInput /></div>
            <Note placeholder="本部の査定ジャッジ済みならその旨、引き取り予定日など" />
            {advanceLocked && (
              <p className="sm:col-span-2 rounded-lg bg-slate-100 p-3 text-sm text-slate-700">
                立て替え申請は、<Link href="/dealer/academy" className="font-bold text-navy-600 underline">アカデミー</Link>のステップ2（コース3〜7）を修了すると使えるようになります。
              </p>
            )}
            <Submit label="立て替えを申請する" disabled={notReady || advanceLocked} />
          </form>
        </section>
      )}

      {tab === 'auction' && (
        <section className="card space-y-3 p-5">
          <h2 className="text-lg font-black">業者オークションへの出品代行</h2>
          <ul className="space-y-1.5 text-sm text-slate-700">
            <li>・本部が会場への出品を代行します。代行料は<b>1台 {formatYen(cfg.auctionListingFee)}</b>（会場の手数料は別）。</li>
            <li>・売れたら決算書を入力します。本部の手数料は<b>利益の{pct(cfg.dealCommissionRate)}</b>（立て替えた車は{pct(cfg.advanceCommissionRate)}）。</li>
            <li>・小売りしたい車は、BUYMOダイレクトに載せることもできます。</li>
          </ul>
          <div className="flex flex-wrap gap-2">
            <Link href="/dealer/auctions/new" className="btn-accent">出品代行を依頼する<ArrowRight className="h-4 w-4" /></Link>
            <Link href="/dealer/auctions" className="btn-outline">出品中・決算を見る</Link>
            <Link href="/dealer/listings" className="btn-outline">BUYMOダイレクトに載せる</Link>
          </div>
        </section>
      )}

      {tab !== 'auction' && (
        <section>
          <h2 className="mb-2 text-lg font-black">{KIND_LABEL[tab]}の履歴</h2>
          {list.length === 0 ? (
            <div className="card p-6 text-center text-sm text-slate-500">まだありません。</div>
          ) : (
            <ul className="space-y-2">
              {list.map((r) => (
                <li key={r.id} className="card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold">No.{r.req_no} {r.car_name}</p>
                      <p className="text-xs text-slate-500">
                        {[r.model_year && `${r.model_year}年`, r.mileage != null && `${r.mileage.toLocaleString('ja-JP')}km`].filter(Boolean).join('・')}
                        {' ・ '}{formatDateTime(r.created_at)}
                      </p>
                    </div>
                    <span className={`badge ${STATUS_CLS[r.status]}`}>{STATUS_LABEL[r.status]}</span>
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
                    <Item label={r.kind === 'judge' ? 'あなたの査定額' : '買取予定額'} value={r.self_price} />
                    {r.kind === 'advance' && <Item label="立て替え希望" value={r.requested_amount} />}
                    <Item label="売り先の見込み" value={r.expected_sale} />
                    {r.hq_amount != null && <Item label={r.kind === 'judge' ? '本部の判断額' : '承認額'} value={r.hq_amount} strong />}
                  </dl>
                  {r.hq_comment && <p className="mt-2 rounded-lg bg-navy-50 p-2 text-sm text-navy-800"><b>本部より：</b>{r.hq_comment}</p>}
                  {r.status === 'pending' && (
                    <form action={withdrawSupportRequest.bind(null, r.id)} className="mt-2 text-right">
                      <button className="text-xs font-bold text-slate-500 hover:underline">取り下げる</button>
                    </form>
                  )}
                  {expectedProfit(r) != null && (
                    <p className="mt-1 text-xs text-slate-500">見込みの粗利：{formatYen(expectedProfit(r)!)}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function CarFields() {
  return (
    <>
      <div className="sm:col-span-2"><label className="label">車名・グレード *</label><input name="car_name" required className="input" placeholder="トヨタ プリウス S" /></div>
      <div><label className="label">メーカー</label><input name="maker" className="input" placeholder="トヨタ" /></div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label">年式</label><input name="model_year" type="number" inputMode="numeric" className="input" placeholder="2019" /></div>
        <div><label className="label">走行距離(km)</label><input name="mileage" type="number" inputMode="numeric" className="input" placeholder="52000" /></div>
      </div>
    </>
  );
}
function Money({ name, label, required }: { name: string; label: string; required?: boolean }) {
  return (
    <div><label className="label">{label}{required ? ' *' : ''}（円）</label>
      <YenInput name={name} required={required} placeholder="800,000" /></div>
  );
}
function Route() {
  return (
    <div><label className="label">売り先の予定</label>
      <select name="sale_route" className="input" defaultValue="auction">
        {Object.entries(ROUTE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select></div>
  );
}
function Note({ placeholder }: { placeholder: string }) {
  return <div className="sm:col-span-2"><label className="label">本部へのメモ</label><textarea name="note" rows={3} className="input" placeholder={placeholder} /></div>;
}
function Submit({ label, disabled }: { label: string; disabled?: boolean }) {
  return <div className="sm:col-span-2 flex justify-end"><button className="btn-accent" disabled={disabled}>{label}</button></div>;
}
function Item({ label, value, strong }: { label: string; value: number | null; strong?: boolean }) {
  return (
    <div><dt className="text-xs text-slate-500">{label}</dt>
      <dd className={strong ? 'font-black text-navy-700' : 'font-bold'}>{value != null ? formatYen(value) : '—'}</dd></div>
  );
}
