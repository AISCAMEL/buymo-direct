import type { Metadata } from 'next';
import { SupabaseStore } from '@/lib/leads/store';
import { checkDealToken, isDealId } from '@/lib/deal/service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'ご案内メールの配信停止', robots: { index: false, follow: false }, referrer: 'no-referrer' };

/** ご案内メール（ステップメール・声かけ）の配信停止。開いただけでは止めず、ボタンで止める */
export default async function MailStopPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string; r?: string }> }) {
  const { id } = await params;
  const { t = '', r } = await searchParams;
  const lead = isDealId(id) ? await new SupabaseStore().getLead(id).catch(() => null) : null;
  const valid = !!lead && checkDealToken(t, 'stop', lead) === 'ok';
  const stopped = valid && !!lead.followups?.optout_at;
  return (
    <div className="card mx-auto max-w-xl space-y-4 p-6">
      <h1 className="text-xl font-black">ご案内メールの配信停止</h1>
      {!valid ? (
        <p className="text-sm">このリンクは使えません。最新のメールにある「配信を停止」のリンクから開くか、お電話（<a className="font-bold underline" href="tel:+815017215674">050-1721-5674</a>）でお知らせください。</p>
      ) : stopped ? (
        <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">配信を停止しました。お手続きの進み具合をお知らせする自動メールは、今後お送りしません。</p>
      ) : (
        <>
          {r === 'ng' && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-700">停止できませんでした。もう一度お試しください。</p>}
          <p className="text-sm leading-relaxed">お手続きの進み具合や、次にやることをお知らせする自動メールを止めます。契約書のご案内など、お取引に必要な個別のご連絡は、これまでどおりお送りします。</p>
          <form method="post" action={`/api/deal/stop?id=${id}&t=${encodeURIComponent(t)}`}>
            <input type="hidden" name="from" value="page" />
            <button type="submit" className="btn-primary w-full sm:w-auto">配信を停止する</button>
          </form>
        </>
      )}
    </div>
  );
}
