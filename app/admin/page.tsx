import Link from 'next/link';
import { Users, Car, ShieldCheck, Star, Wallet, Banknote } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { formatYen } from '@/lib/format';

export const dynamic = 'force-dynamic';

function KpiCard({ icon: Icon, label, value, sub }: { icon: any; label: string; value: string; sub?: string }) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 text-slate-400">
        <Icon className="h-4 w-4" />
        <span className="text-xs font-bold">{label}</span>
      </div>
      <p className="mt-2 text-2xl font-black text-navy-600">{value}</p>
      {sub && <p className="text-xs text-slate-400">{sub}</p>}
    </div>
  );
}

export default async function AdminDashboard() {
  const supabase = await createClient();

  // 管理者は is_admin() ポリシーで横断的に閲覧可能
  const [{ count: userCount }, listingsRes, escrowRes, loansRes, reviewsRes, reportsRes, buybackRes, riskRes] = await Promise.all([
    supabase.from('profiles').select('*', { count: 'exact', head: true }),
    supabase.from('listings').select('status'),
    supabase.from('escrow_transactions').select('status, amount, escrow_fee, seller_fee, title_fee, installment_fee'),
    supabase.from('loan_applications').select('status'),
    supabase.from('reviews').select('rating'),
    supabase.from('reports').select('status'),
    supabase.from('buyback_requests').select('status, buyback_price'),
    supabase.from('moderation_events').select('level'),
  ]);

  const listings = (listingsRes.data ?? []) as { status: string }[];
  const byStatus = (s: string) => listings.filter((l) => l.status === s).length;

  const escrows = (escrowRes.data ?? []) as any[];
  const completed = escrows.filter((e) => e.status === 'completed');
  const gmv = completed.reduce((s, e) => s + (e.amount ?? 0), 0);
  const feeRevenue = completed.reduce((s, e) => s + (e.escrow_fee ?? 0) + (e.seller_fee ?? 0) + (e.title_fee ?? 0) + (e.installment_fee ?? 0), 0);
  const activeEscrow = escrows.filter((e) => !['completed', 'cancelled'].includes(e.status)).length;
  const disputed = escrows.filter((e) => e.status === 'disputed').length;

  const loans = (loansRes.data ?? []) as { status: string }[];
  const pendingLoans = loans.filter((l) => l.status === 'submitted' || l.status === 'reviewing').length;

  const reviews = (reviewsRes.data ?? []) as { rating: number }[];
  const avgRating = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;

  const reports = (reportsRes.data ?? []) as { status: string }[];
  const openReports = reports.filter((r) => r.status === 'open').length;

  const riskEvents = (riskRes.data ?? []) as { level: number }[];
  const highRisk = riskEvents.filter((e) => e.level >= 2).length;

  const buybacks = (buybackRes.data ?? []) as { status: string; buyback_price: number }[];
  const buybackPending = buybacks.filter((b) => b.status === 'pending' || b.status === 'in_review').length;
  const buybackCompleted = buybacks.filter((b) => b.status === 'completed');
  const buybackGmv = buybackCompleted.reduce((s, b) => s + (b.buyback_price ?? 0), 0);

  // ── 毎日の対応（件数）。RLSで閉じているテーブルはサービスロールで数える。テーブル未作成なら0。
  const svc = createServiceClient();
  const countOf = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
    try { const r = await q; return r.error ? 0 : r.count ?? 0; } catch { return 0; }
  };
  const [supportPending, heldListings, appraisalPending, omakaseNew, contactNew, referralToConfirm, referralToReward] = await Promise.all([
    countOf(svc.from('dealer_support_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
    countOf(svc.from('listings').select('id', { count: 'exact', head: true }).eq('status', 'draft')),
    countOf(svc.from('appraisal_requests').select('id', { count: 'exact', head: true }).in('status', ['pending', 'in_review'])),
    countOf(svc.from('ops_applications').select('id', { count: 'exact', head: true }).eq('kind', 'omakase').eq('is_test', false).in('status', ['new', 'reviewing', 'preparing'])),
    countOf(svc.from('contact_messages').select('id', { count: 'exact', head: true }).eq('status', 'new')),
    countOf(svc.from('referrals').select('id', { count: 'exact', head: true }).eq('status', 'registered')),
    countOf(svc.from('referrals').select('id', { count: 'exact', head: true }).eq('status', 'completed')),
  ]);
  const todos = [
    { href: '/admin/dealer-support', label: '加盟店サポートの返答待ち', sub: '査定ジャッジは営業時間内に即答', n: supportPending, urgent: true },
    { href: '/admin/listing-checks', label: '非公開で確認待ちの出品', sub: 'AI出品監視で止めた出品', n: heldListings, urgent: true },
    { href: '/admin/appraisals', label: '査定依頼', sub: 'お客様からの買取査定', n: appraisalPending, urgent: true },
    { href: '/admin/omakase', label: 'おまかせ出品（掲載前）', sub: '受付〜出品準備中の申込', n: omakaseNew, urgent: true },
    { href: '/admin/contact', label: '未対応のお問い合わせ', sub: 'AIチャットで解決しなかった相談も届く', n: contactNew, urgent: true },
    { href: '/admin/referrals', label: '紹介の特典を送る', sub: '成約済み・ギフト未送付', n: referralToReward, urgent: true },
    { href: '/admin/loans', label: '未処理のローン審査', sub: '付帯サービス', n: pendingLoans, urgent: true },
    { href: '/admin/escrow', label: '係争中の取引', sub: '個人売買', n: disputed, urgent: true },
    { href: '/admin/reports', label: '未対応の通報', sub: 'サポート', n: openReports, urgent: true },
    { href: '/admin/buyback', label: '買取保証の審査待ち', sub: '買取査定', n: buybackPending, urgent: true },
    { href: '/admin/referrals', label: '紹介の成約待ち', sub: '登録済み・取引待ち（見守るだけ）', n: referralToConfirm, urgent: false },
  ];
  const totalTodo = todos.filter((t) => t.urgent).reduce((a, t) => a + t.n, 0);
  void highRisk;

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-black text-slate-800">
          今日やること
          <span className={`badge ${totalTodo ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>{totalTodo ? `${totalTodo} 件` : 'すべて対応済み'}</span>
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {[...todos].sort((a, b) => Number(b.n > 0 && b.urgent) - Number(a.n > 0 && a.urgent)).map((t) => (
            <Link key={t.label} href={t.href} className={`card flex items-center justify-between gap-3 p-4 transition hover:shadow-md ${t.n > 0 && t.urgent ? 'border-l-4 border-l-red-400' : ''}`}>
              <span className="min-w-0">
                <span className="block font-bold">{t.label}</span>
                <span className="block text-xs text-slate-500">{t.sub}</span>
              </span>
              <span className={`badge shrink-0 ${t.n > 0 && t.urgent ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-500'}`}>{t.n} 件</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-black text-slate-800">主要指標</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard icon={Users} label="登録ユーザー" value={`${userCount ?? 0}`} />
        <KpiCard icon={Car} label="出品（公開中）" value={`${byStatus('active')}`} sub={`商談中 ${byStatus('reserved')} / 売約 ${byStatus('sold')}`} />
        <KpiCard icon={Wallet} label="成約GMV" value={formatYen(gmv)} sub={`成約 ${completed.length} 件`} />
        <KpiCard icon={ShieldCheck} label="手数料売上" value={formatYen(feeRevenue)} sub="エスクロー+名義+分割" />
        <KpiCard icon={ShieldCheck} label="進行中の取引" value={`${activeEscrow}`} sub={disputed ? `係争 ${disputed} 件` : '係争なし'} />
        <KpiCard icon={Star} label="平均評価" value={reviews.length ? avgRating.toFixed(2) : '—'} sub={`${reviews.length} 件`} />
        <KpiCard icon={Banknote} label="買取実績（GMV）" value={formatYen(buybackGmv)} sub={`買取完了 ${buybackCompleted.length} 件`} />
        <KpiCard icon={Banknote} label="買取 審査待ち" value={`${buybackPending}`} sub="申請受付・審査中" />
      </div>
      </section>

    </div>
  );
}
