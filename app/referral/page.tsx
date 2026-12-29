import Link from 'next/link';
import { Gift, Send, ClipboardCheck, BadgeCheck } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { REFERRER_REWARD, REFERRED_BENEFITS } from '@/lib/referral';

export const metadata = {
  title: '紹介する｜知り合いを紹介して、成約で特典',
  description: '車を売りたい・買いたい知り合いをBUYMOに紹介すると、成約1件ごとに5,000円分のデジタルギフト。紹介された方にも特典があります。',
  alternates: { canonical: '/referral' },
};

export default async function ReferralPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const yen = REFERRER_REWARD.toLocaleString('ja-JP');

  return (
    <div className="space-y-8">
      <section className="rounded-3xl bg-navy-700 px-6 py-10 text-white sm:px-10">
        <p className="flex items-center gap-1.5 text-sm font-bold text-accent-300"><Gift className="h-4 w-4" />紹介する</p>
        <h1 className="mt-2 text-3xl font-black leading-tight sm:text-4xl">知り合いを紹介して、<br />成約で{yen}円分のギフト。</h1>
        <p className="mt-3 max-w-xl text-sm text-navy-100 sm:text-base">
          車を売りたい・買いたい方に、あなた専用の紹介リンクを送ってください。成約すると、あなたに{yen}円分のデジタルギフト。紹介された方にも特典があります。
        </p>
        <Link href={user ? '/dashboard/referral' : '/signup?redirect=/dashboard/referral'} className="btn-accent mt-6">
          {user ? '紹介リンクを取得する' : '無料登録して紹介リンクを取得'}
        </Link>
      </section>

      <section>
        <h2 className="mb-3 text-xl font-black text-navy-800">紹介の流れ</h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: Send, t: 'リンクを送る', d: 'マイページの紹介リンクを、LINE・メール・SNSで送ります。' },
            { icon: ClipboardCheck, t: '相手が申し込む', d: 'リンクから登録して査定・購入すると、あなたの紹介として記録されます。' },
            { icon: BadgeCheck, t: '成約で特典', d: '取引が完了すると、本部が確認して特典をお送りします。' },
          ].map((s, i) => (
            <li key={s.t} className="card p-5">
              <s.icon className="h-6 w-6 text-accent-600" />
              <p className="mt-2 font-black">{i + 1}. {s.t}</p>
              <p className="mt-1 text-sm text-slate-600">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        <div className="card p-5">
          <p className="text-sm font-bold text-slate-500">紹介した方</p>
          <p className="mt-1 text-lg font-black">成約1件ごとに {yen}円分のデジタルギフト</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-bold text-slate-500">紹介された方</p>
          <p className="mt-1 font-black">買取なら「{REFERRED_BENEFITS.bonus5000}」</p>
          <p className="font-black">購入なら「{REFERRED_BENEFITS.free_transfer}」</p>
        </div>
      </section>

      <section className="rounded-2xl bg-slate-50 p-5 text-xs leading-relaxed text-slate-500">
        <p className="font-bold text-slate-700">ご注意</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-4">
          <li>紹介された方が、紹介リンクを開いてから30日以内に会員登録し、登録から30日以内に紹介として記録された場合が対象です。</li>
          <li>ご自身・同じ世帯の方の紹介、すでに会員の方の紹介は対象外です。</li>
          <li>成約の確認は本部が行います。キャンセル・返品になった取引は対象外です。</li>
          <li>特典の内容は予告なく変更することがあります。</li>
        </ul>
      </section>
    </div>
  );
}
