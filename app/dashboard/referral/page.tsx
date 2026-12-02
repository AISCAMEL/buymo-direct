import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { Gift } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { getOrCreateCode, maskName } from '@/lib/referral-server';
import {
  REFERRER_REWARD, REFERRED_BENEFITS, REFERRAL_STATUS_LABEL, DEAL_KIND_LABEL, REF_CLAIM_WINDOW_DAYS,
  type ReferralStatus,
} from '@/lib/referral';
import { formatDate } from '@/lib/format';
import { ReferralShare } from '@/components/ReferralShare';
import { enterReferralCode } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: '紹介する | マイページ' };

const CLAIM_MSG: Record<string, string> = {
  ok: '紹介コードを登録しました。成約すると特典が使えます。',
  invalid: 'その紹介コードは見つかりませんでした。',
  self: 'ご自身の紹介コードは使えません。',
  already: 'すでに紹介コードが登録されています。',
  too_old: `紹介コードは、会員登録から${REF_CLAIM_WINDOW_DAYS}日以内に登録できます。`,
  unavailable: 'いまは登録できません。時間をおいてお試しください。',
};

type Row = { id: string; referred_user_id: string; status: ReferralStatus; deal_kind: string | null; created_at: string; rewarded_at: string | null; reward_amount: number };

export default async function DashboardReferralPage({ searchParams }: { searchParams: Promise<{ claim?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/dashboard/referral');

  const code = await getOrCreateCode(user.id);
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'buymo.me';
  const proto = h.get('x-forwarded-proto') ?? 'https';
  const url = code ? `${proto}://${host}/r/${code}` : null;

  const svc = createServiceClient();
  const { data: mine } = await svc.from('referrals').select('id, referred_user_id, status, deal_kind, created_at, rewarded_at, reward_amount').eq('referrer_id', user.id).order('created_at', { ascending: false });
  const rows = (mine ?? []) as Row[];
  const ids = rows.map((r) => r.referred_user_id);
  const { data: profs } = ids.length ? await svc.from('profiles').select('id, display_name').in('id', ids) : { data: [] };
  const nameOf = new Map(((profs ?? []) as { id: string; display_name: string | null }[]).map((p) => [p.id, p.display_name]));
  const { data: me } = await svc.from('referrals').select('status, referred_benefit').eq('referred_user_id', user.id).maybeSingle();
  const referredMe = me as { status: ReferralStatus; referred_benefit: string | null } | null;

  const deals = rows.filter((r) => r.status === 'completed' || r.status === 'rewarded').length;
  const rewarded = rows.filter((r) => r.status === 'rewarded').reduce((a, r) => a + (r.reward_amount ?? 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black"><Gift className="h-6 w-6 text-accent-600" />紹介する</h1>
        <p className="mt-1 text-sm text-slate-600">
          車を売りたい・買いたい方に、あなた専用の紹介リンクを送ってください。成約すると、あなたに<b>{REFERRER_REWARD.toLocaleString('ja-JP')}円分のデジタルギフト</b>。
          紹介された方にも、買取なら「{REFERRED_BENEFITS.bonus5000}」、購入なら「{REFERRED_BENEFITS.free_transfer}」の特典があります。
          <Link href="/referral" className="ml-1 font-bold text-navy-600 underline">くわしく</Link>
        </p>
      </div>

      {sp.claim && CLAIM_MSG[sp.claim] && (
        <p className={`rounded-xl p-3 text-sm font-bold ${sp.claim === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>{CLAIM_MSG[sp.claim]}</p>
      )}

      <section className="card p-5">
        <h2 className="mb-3 font-black">あなたの紹介リンク</h2>
        {url && code ? <ReferralShare url={url} code={code} /> : <p className="text-sm text-slate-500">紹介リンクは準備中です（本部で設定が終わると表示されます）。</p>}
      </section>

      <section className="grid grid-cols-3 gap-2">
        <Stat label="紹介した人" value={`${rows.length}人`} />
        <Stat label="成約" value={`${deals}件`} />
        <Stat label="受け取った特典" value={`${rewarded.toLocaleString('ja-JP')}円分`} />
      </section>

      <section>
        <h2 className="mb-2 font-black">紹介の状況</h2>
        {rows.length === 0 ? (
          <div className="card p-6 text-center text-sm text-slate-500">まだ紹介はありません。まずはリンクを送ってみましょう。</div>
        ) : (
          <ul className="card divide-y divide-slate-100">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <span><b>{maskName(nameOf.get(r.referred_user_id))}</b>さん<span className="ml-2 text-xs text-slate-400">{formatDate(r.created_at)} 登録</span></span>
                <span className="text-slate-600">{r.deal_kind ? DEAL_KIND_LABEL[r.deal_kind] ?? r.deal_kind : '—'}</span>
                <span className={`badge ${r.status === 'rewarded' ? 'bg-emerald-100 text-emerald-700' : r.status === 'completed' ? 'bg-sky-100 text-sky-700' : r.status === 'cancelled' ? 'bg-slate-100 text-slate-500' : 'bg-amber-100 text-amber-800'}`}>
                  {REFERRAL_STATUS_LABEL[r.status]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card p-5">
        <h2 className="font-black">紹介コードをお持ちの方</h2>
        {referredMe ? (
          <p className="mt-1 text-sm text-slate-600">
            ご紹介で登録されています（{REFERRAL_STATUS_LABEL[referredMe.status]}）。買取なら「{REFERRED_BENEFITS.bonus5000}」、購入なら「{REFERRED_BENEFITS.free_transfer}」が成約時に適用されます。
          </p>
        ) : (
          <form action={enterReferralCode} className="mt-2 flex gap-2">
            <input name="code" required className="input flex-1 font-mono uppercase" placeholder="例）ABCD2345" maxLength={12} />
            <button className="btn-outline shrink-0">登録する</button>
          </form>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-3 text-center">
      <p className="text-xs font-bold text-slate-500">{label}</p>
      <p className="mt-0.5 text-lg font-black tabular-nums text-navy-700">{value}</p>
    </div>
  );
}
