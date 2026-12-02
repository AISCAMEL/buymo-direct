import Link from 'next/link';
import { Gift, ClipboardCheck, Search } from 'lucide-react';
import { findReferrer, maskName } from '@/lib/referral-server';
import { normalizeCode, REFERRED_BENEFITS } from '@/lib/referral';
import { ReferralCookie } from '@/components/ReferralCookie';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'BUYMOへようこそ（ご紹介）', robots: { index: false } };

export default async function ReferralLanding({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const c = normalizeCode(code);
  const ref = c ? await findReferrer(c).catch(() => null) : null;

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-4">
      {ref && c && <ReferralCookie code={c} />}
      <section className="rounded-3xl bg-navy-700 p-7 text-white">
        <p className="flex items-center gap-1.5 text-sm font-bold text-accent-300"><Gift className="h-4 w-4" />ご紹介の特典</p>
        <h1 className="mt-2 text-2xl font-black leading-snug sm:text-3xl">
          {ref ? `${maskName(ref.name)}さんからのご紹介です。` : 'BUYMOへようこそ。'}
        </h1>
        {ref ? (
          <ul className="mt-4 space-y-1.5 text-sm text-navy-100">
            <li>・車を<b className="text-white">買取</b>に出すと、<b className="text-white">{REFERRED_BENEFITS.bonus5000}</b></li>
            <li>・個人売買で<b className="text-white">車を買う</b>と、<b className="text-white">{REFERRED_BENEFITS.free_transfer}</b></li>
            <li className="text-xs text-navy-200">※ 30日以内に会員登録（無料）すると、ご紹介として記録されます。特典は成約時に適用します。</li>
          </ul>
        ) : (
          <p className="mt-3 text-sm text-navy-100">紹介リンクが見つかりませんでした。紹介してくれた方に、リンクかコードをもう一度確認してください。</p>
        )}
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/listings/valuation" className="card flex items-center gap-3 p-5 hover:shadow-md">
          <ClipboardCheck className="h-8 w-8 shrink-0 text-accent-600" />
          <span><b className="block">無料で査定する</b><span className="text-sm text-slate-500">約3分の入力で買取価格の目安</span></span>
        </Link>
        <Link href="/listings" className="card flex items-center gap-3 p-5 hover:shadow-md">
          <Search className="h-8 w-8 shrink-0 text-accent-600" />
          <span><b className="block">車を探す</b><span className="text-sm text-slate-500">オーナーから直接買える</span></span>
        </Link>
      </div>
      {ref && (
        <p className="text-center text-sm">
          まだ会員でない方は <Link href="/signup" className="font-bold text-navy-600 underline">無料で会員登録</Link>（ご紹介として記録されます）
        </p>
      )}
    </div>
  );
}
