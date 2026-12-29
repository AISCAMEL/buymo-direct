import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Sparkles } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { listingsOfApps, omakaseAppsFor } from '@/lib/omakase-db';
import { LISTING_LABEL, omakaseListingId } from '@/lib/omakase';
import { omakaseCase } from '@/lib/case-status';
import { StatusCard } from '@/components/StatusTimeline';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'おまかせ出品' };

// おまかせ出品の申込・進み具合・掲載した出品ページ（状態は管理画面の「おまかせ出品」と同じ記録を見る）
export default async function DashboardOmakasePage() {
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) redirect('/login?redirect=/dashboard/omakase');
  let rows: { key: string; c: ReturnType<typeof omakaseCase>; listing: string | null }[] | null = null;
  try {
    const { apps, leads } = await omakaseAppsFor({ userId: user.id, email: user.email_confirmed_at ? user.email : null });
    const listings = await listingsOfApps(apps);
    rows = apps.map((a) => {
      const l = listings.get(omakaseListingId(a) ?? '');
      const lead = leads.find((x) => (x.refs ?? []).some((r) => r.table === 'ops_applications' && r.id === a.id));
      return { key: a.id, c: omakaseCase(a, lead?.case_id ?? null, l), listing: l ? `${l.title}（${LISTING_LABEL[l.status] ?? l.status}）` : null };
    });
  } catch (e) { console.error('[omakase] マイページの読み込みに失敗:', e instanceof Error ? e.message : e); }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-black"><Sparkles className="h-6 w-6 text-accent-600" />おまかせ出品</h1>
        <Link href="/sell/omakase/apply" className="btn-accent text-sm">新しく申し込む</Link>
      </div>
      {!rows ? (
        <p role="alert" className="card p-6 text-sm text-red-700">申込を読み込めませんでした。時間をおいて、もう一度開いてください。</p>
      ) : rows.length === 0 ? (
        <div className="card space-y-3 p-8 text-center text-sm text-slate-600">
          <p>このアカウントのおまかせ出品のお申し込みはまだありません。</p>
          <p>ログインせずに申し込んだ方は、<Link href="/status" className="font-bold underline">申込状況の確認</Link>で、申込時のメールアドレスから確認できます。</p>
        </div>
      ) : (
        <ul className="space-y-4" data-part="omakase-list">
          {rows.map((r) => (
            <li key={r.key} className="space-y-1">
              <StatusCard c={r.c} />
              {r.listing && <p className="px-2 text-xs text-slate-500">出品：{r.listing}</p>}
            </li>
          ))}
        </ul>
      )}
      <Link href="/dashboard/listings" className="inline-flex items-center gap-1 text-sm font-bold text-navy-600">出品中の車を見る<ArrowRight className="h-4 w-4" /></Link>
    </div>
  );
}
