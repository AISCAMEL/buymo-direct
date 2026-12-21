import Link from 'next/link';
import { Package, Users, TrendingUp, ShieldCheck, Clock, FileText, Receipt, Sparkles } from 'lucide-react';
import { requireDealer } from '@/lib/dealer';
import { formatYen } from '@/lib/format';
import { DealerFlowGuide } from '@/components/DealerFlowGuide';
import { GuideLink } from '@/components/GuideView';

export const dynamic = 'force-dynamic';

export default async function DealerDashboardPage() {
  const { supabase, dealer } = await requireDealer() as any;

  const s = supabase as any;

  const [
    { count: activeCount },
    { count: soldCount },
    { data: escrows },
    { data: dealerInfo },
    { count: staffCount },
    { data: quoteRows },
    { data: invoiceRows },
    { data: chargeRows },
    { data: saleRows },
  ] = await Promise.all([
    s.from('listings').select('id', { count: 'exact', head: true })
      .eq('dealer_id', dealer.dealerId).eq('status', 'active'),
    s.from('listings').select('id', { count: 'exact', head: true })
      .eq('dealer_id', dealer.dealerId).eq('status', 'sold'),
    s.from('escrow_transactions')
      .select('amount, status')
      .eq('status', 'completed')
      .in('listing_id',
        (await s.from('listings').select('id').eq('dealer_id', dealer.dealerId)).data?.map((l: any) => l.id) ?? []
      ),
    s.from('dealers').select('name, status, commission_rate, approved_at, rejection_note').eq('id', dealer.dealerId).maybeSingle(),
    s.from('dealer_staff').select('id', { count: 'exact', head: true }).eq('dealer_id', dealer.dealerId),
    s.from('quotes').select('status').eq('dealer_id', dealer.dealerId),
    s.from('invoices').select('status, total, paid_amount').eq('dealer_id', dealer.dealerId),
    s.from('case_charges').select('total, status').eq('partner_id', dealer.dealerId).in('status', ['pending', 'invoiced']),
    s.from('sale_commissions').select('total, status').eq('dealer_id', dealer.dealerId).in('status', ['pending', 'invoiced']),
  ]);

  const gmv = (escrows ?? []).reduce((s: number, t: any) => s + (t.amount ?? 0), 0);
  // 未払いの手数料（案件＋販売）。手数料・請求画面の「お支払い予定」と同じ集計
  const unpaidFees =
    ((chargeRows ?? []) as { total: number }[]).reduce((sum, c) => sum + (c.total ?? 0), 0) +
    ((saleRows ?? []) as { total: number }[]).reduce((sum, c) => sum + (c.total ?? 0), 0);

  const quotes = (quoteRows ?? []) as { status: string }[];
  const invoices = (invoiceRows ?? []) as { status: string; total: number; paid_amount: number }[];
  const quoteOpen = quotes.filter((q) => ['draft', 'sent', 'accepted'].includes(q.status)).length;
  const invoiceOpen = invoices.filter((v) => ['issued', 'sent', 'awaiting_payment', 'partially_paid'].includes(v.status)).length;
  const outstanding = invoices
    .filter((v) => v.status !== 'cancelled')
    .reduce((sum, v) => sum + Math.max(0, (v.total ?? 0) - (v.paid_amount ?? 0)), 0);

  // オークション サマリー（今月）。新テーブル未作成でも落ちないようガード。
  let auc = { listed: 0, settled: 0, due: 0 };
  try {
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const [{ count: listedCount }, { data: settRows }] = await Promise.all([
      s.from('auction_listings').select('id', { count: 'exact', head: true }).eq('dealer_id', dealer.dealerId).gte('created_at', monthStart.toISOString()),
      s.from('auction_settlements').select('total_due').eq('dealer_id', dealer.dealerId).gte('created_at', monthStart.toISOString()),
    ]);
    const setts = (settRows ?? []) as { total_due: number }[];
    auc = { listed: listedCount ?? 0, settled: setts.length, due: setts.reduce((sum, r) => sum + (r.total_due ?? 0), 0) };
  } catch { /* オークション未導入時は無視 */ }

  const kpis = [
    { icon: Package, label: '公開中在庫', value: String(activeCount ?? 0) + '台', href: '/dealer/listings' },
    { icon: FileText, label: '進行中の見積', value: String(quoteOpen), href: '/dealer/quotes' },
    { icon: Receipt, label: '進行中の請求', value: String(invoiceOpen), href: '/dealer/invoices' },
    { icon: Receipt, label: '未回収額', value: formatYen(outstanding), href: '/dealer/invoices' },
    { icon: ShieldCheck, label: '成約件数', value: String(soldCount ?? 0) + '台', href: '/dealer/listings?status=sold' },
    { icon: TrendingUp, label: '成約 GMV', value: formatYen(gmv), href: '/dealer/analytics' },
    { icon: TrendingUp, label: '手数料のお支払い予定（税込）', value: formatYen(unpaidFees), href: '/dealer/billing' },
    { icon: Users, label: 'スタッフ数', value: String(staffCount ?? 0) + '名', href: '/dealer/staff' },
  ];

  // スキル（提供サービス）未登録の検知 → 依頼受注 or 買取加盟へ誘導
  const { count: skillCount } = await s
    .from('partner_skills')
    .select('id', { count: 'exact', head: true })
    .eq('dealer_id', dealer.dealerId)
    .eq('active', true);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-black">ダッシュボード</h1>
      <GuideLink href="/dealer/guide" text="加盟店ページの使い方ガイド（どこに何があるか・仕事の流れ）" />

      <DealerFlowGuide />

      {skillCount === 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border-2 border-gold-300 bg-gold-50 p-4 sm:flex-row sm:items-center">
          <Sparkles className="h-6 w-6 shrink-0 text-gold-600" />
          <div className="flex-1">
            <p className="font-black text-navy-800">まだスキル（提供サービス）が未登録です</p>
            <p className="text-sm text-slate-600">
              スキルを登録すると、顧客から<strong>依頼が届きます</strong>（成約時のみ手数料）。買取をやりたい場合は<strong>買取加盟</strong>へ。
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/dealer/skills" className="btn-accent px-4 py-2 text-sm">スキルを登録</Link>
            <Link href="/join" className="btn-gold px-4 py-2 text-sm">買取を始める</Link>
          </div>
        </div>
      )}

      <div className="flex items-start gap-3 rounded-2xl border border-navy-200 bg-navy-50 p-4">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-navy-600" />
        <p className="text-sm text-slate-700">
          <span className="font-black text-slate-800">ダイレクト販売（B2C）</span>：貴店の在庫を全国の購入希望者へ販売できます。問い合わせ → 見積 → 請求 → 入金 → 成約までBUYMO内で管理できます。
        </p>
      </div>

      {dealerInfo?.status === 'suspended' && (
        <div className="card border-red-200 bg-red-50 p-5">
          <p className="font-bold text-red-700">加盟店の利用は停止中です</p>
          <p className="mt-1 text-sm text-red-600">公開していた車両は非公開になっています。新しい出品もできません。詳しくは<Link href="/dealer/support" className="font-bold underline">本部サポート</Link>へお問い合わせください。</p>
        </div>
      )}

      {dealerInfo?.status === 'pending' && dealerInfo.rejection_note && (
        <div className="card border-red-200 bg-red-50 p-5">
          <p className="font-bold text-red-700">今回は承認できませんでした</p>
          <p className="mt-1 whitespace-pre-line text-sm text-red-700">理由：{dealerInfo.rejection_note}</p>
          <p className="mt-2 text-sm text-red-600"><Link href="/dealer/settings" className="font-bold underline">店舗設定</Link>で内容を直したら、<Link href="/dealer/support" className="font-bold underline">本部サポート</Link>へご連絡ください。もう一度審査します。</p>
        </div>
      )}

      {dealerInfo?.status === 'pending' && !dealerInfo.rejection_note && (
        <div className="card border-amber-200 bg-amber-50 p-5">
          <p className="font-bold text-amber-700">
            <Clock className="mr-1.5 inline h-4 w-4" />
            加盟店申込は審査中です
          </p>
          <p className="mt-1 text-sm text-amber-600">本部の承認後、すべての機能が利用可能になります（通常1〜3営業日）。</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map(({ icon: Icon, label, value, href }) => (
          <Link key={label} href={href} className="card p-5 transition hover:shadow-md">
            <Icon className="h-5 w-5 text-navy-400" />
            <p className="mt-2 text-2xl font-black text-navy-700">{value}</p>
            <p className="text-sm text-slate-500">{label}</p>
          </Link>
        ))}
      </div>

      {/* 今月のオークション */}
      <div className="card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-bold"><TrendingUp className="h-5 w-5 text-navy-500" />今月のオークション</h2>
          <Link href="/dealer/auctions" className="text-sm font-bold text-navy-600 hover:underline">管理する →</Link>
        </div>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div><p className="text-xl font-black text-navy-700 sm:text-2xl">{auc.listed}</p><p className="text-xs text-slate-500">出品（今月）</p></div>
          <div><p className="text-xl font-black text-navy-700 sm:text-2xl">{auc.settled}</p><p className="text-xs text-slate-500">決算済み</p></div>
          <div><p className="text-xl font-black text-navy-700 sm:text-2xl">{formatYen(auc.due)}</p><p className="text-xs text-slate-500">本部支払い見込み</p></div>
        </div>
        <p className="mt-2 text-xs text-slate-400">出品料＋成約手数料（利益×料率）の合計見込みです。</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-3 font-bold">クイックアクション</h2>
          <div className="space-y-2">
            {dealerInfo?.status === 'approved' ? (
              <>
                <Link href="/sell" className="btn-accent block text-center text-sm">新規在庫を出品する</Link>
                <Link href="/dealer/auctions/new" className="btn-outline block text-center text-sm">オークションに出品する</Link>
                <Link href="/dashboard/listings/import" className="btn-outline block text-center text-sm">CSV 一括インポート</Link>
              </>
            ) : (
              <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">出品は、本部の承認後（停止中の場合は解除後）に使えます。</p>
            )}
            <Link href="/dealer/api-keys" className="btn-outline block text-center text-sm">API キー / Webhook</Link>
          </div>
        </div>
        <div className="card p-5">
          <h2 className="mb-3 font-bold">加盟店情報</h2>
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">店舗名</dt>
              <dd className="font-bold">{dealerInfo?.name}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">ステータス</dt>
              <dd className={`font-bold ${dealerInfo?.status === 'approved' ? 'text-emerald-600' : dealerInfo?.status === 'suspended' ? 'text-red-500' : 'text-amber-500'}`}>
                {({ pending: '審査中', approved: '承認済み', suspended: '停止中' } as Record<string, string>)[dealerInfo?.status ?? 'pending']}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">成約手数料率</dt>
              <dd className="font-bold">{dealerInfo?.commission_rate}%</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
