import Link from 'next/link';
import { isNewsletterToken } from '@/lib/newsletter/core';
import { stopNewsletter } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'メールマガジンの配信停止 | BUYMO', robots: { index: false } };

export default async function NewsletterUnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; done?: string }>;
}) {
  const sp = await searchParams;
  const token = sp.token ?? '';

  return (
    <div className="mx-auto max-w-xl space-y-5 py-10">
      <h1 className="text-2xl font-black">メールマガジンの配信停止</h1>
      {sp.done === '1' ? (
        <div className="card space-y-3 p-5">
          <p className="font-bold text-emerald-700">配信を停止しました。</p>
          <p className="text-sm text-slate-600">
            今後、メールマガジンはお送りしません。再開したいときは、マイページの「通知・メール設定」でオンにしてください。
          </p>
          <Link href="/dashboard/settings" className="btn-outline inline-block">通知・メール設定を開く</Link>
        </div>
      ) : sp.done === '0' || !isNewsletterToken(token) ? (
        <div className="card space-y-3 p-5">
          <p className="font-bold text-red-700">このリンクでは停止できませんでした。</p>
          <p className="text-sm text-slate-600">
            メール内の「配信停止」リンクをもう一度開くか、ログインしてマイページの「通知・メール設定」でオフにしてください。
          </p>
          <Link href="/dashboard/settings" className="btn-outline inline-block">通知・メール設定を開く</Link>
        </div>
      ) : (
        <form action={stopNewsletter} className="card space-y-4 p-5">
          <input type="hidden" name="token" value={token} />
          <p className="text-sm text-slate-600">
            BUYMOのメールマガジンの配信を停止します。取引や申込に関する大切なお知らせは、これまでどおりお送りします。
          </p>
          <button type="submit" className="btn-accent w-full py-3">配信を停止する</button>
        </form>
      )}
    </div>
  );
}
