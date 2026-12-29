import { createClient } from '@/lib/supabase/server';
import { statusForUser } from '@/lib/case-status';
import { StatusCard } from '@/components/StatusTimeline';
import { StatusLookup } from '@/components/StatusLookup';
import { ListChecks, Phone } from 'lucide-react';

// 申込状況（LINE の「進み具合を見る」・旧会員ページ member.html の行き先）
export const dynamic = 'force-dynamic';
export const metadata = { title: '申込状況の確認', robots: { index: false, follow: false } };

export default async function StatusPage({ searchParams }: { searchParams: Promise<{ no?: string }> }) {
  const no = /^[A-Za-z]{2,4}-\d{1,8}$/.test((await searchParams).no ?? '') ? (await searchParams).no!.toUpperCase() : '';
  let userCases: Awaited<ReturnType<typeof statusForUser>> = [];
  let email = '';
  try {
    const { data } = await (await createClient()).auth.getUser();
    if (data.user) {
      userCases = await statusForUser(data.user.id, data.user.email_confirmed_at ? data.user.email : null);
      const e = data.user.email ?? '';
      email = /@line\.noreply\.buymo\.me$/.test(e) ? '' : e;
    }
  } catch { /* 未ログインでも照合フォームで見られる */ }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black"><ListChecks className="h-6 w-6 text-accent-600" /> 申込状況の確認</h1>
        <p className="mt-1 text-sm text-slate-600">車買取・廃車買取・おまかせ出品のお申し込みの進み具合を確認できます。会員登録やログインは不要です。</p>
      </div>
      {userCases.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-bold text-navy-800">このアカウントのお申し込み</h2>
          {userCases.map((c) => <StatusCard key={`${c.kind}-${c.id}`} c={c} />)}
        </section>
      )}
      <StatusLookup initialEmail={email} initialNo={no} />
      <div className="card flex items-start gap-3 p-4 text-sm text-slate-600">
        <Phone className="mt-0.5 h-5 w-5 shrink-0 text-accent-600" />
        <p>見つからないときや、お急ぎのときは、お電話（<a className="font-bold" href="tel:+815017215674">050-1721-5674</a>・24時間受付）か <a className="font-bold" href="https://lin.ee/XgqhlBu">LINE</a> でお気軽にお問い合わせください。</p>
      </div>
    </div>
  );
}
