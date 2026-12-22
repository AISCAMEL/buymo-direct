import Link from 'next/link';
import { redirect } from 'next/navigation';
import { DealSteps } from '@/components/deal/DealPanel';
import { dealsOfUser, sessionUser } from '@/lib/deal/service';

export const dynamic = 'force-dynamic';
export const metadata = { title: '契約・引渡し・支払い' };

export default async function MyDealsPage() {
  const user = await sessionUser();
  if (!user) redirect('/login?redirect=/dashboard/deals');
  const rows = await dealsOfUser(user);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">契約・引渡し・支払い</h1>
      <p className="text-sm text-slate-600">車買取のお申し込みの進み具合と、次にやることを確認できます。</p>
      {rows.length === 0 ? <p className="card p-8 text-center text-sm text-slate-500">車買取のお申し込みはまだありません。会員登録の前に申し込んだ方は、<Link href="/status" className="font-bold underline">申込状況のページ</Link>から確認できます。</p> : (
        <ul className="space-y-3">
          {rows.map((v) => {
            const due = v.dues.find((d) => d.state !== 'ok');
            return (
              <li key={v.id}>
                <Link href={`/deal/${v.id}`} className="card block space-y-3 p-4 hover:bg-slate-50">
                  <div className="flex flex-wrap items-baseline justify-between gap-2"><b className="text-navy-800">{v.car}</b><span className="text-xs text-slate-500">{v.caseId && `受付番号 ${v.caseId}`}</span></div>
                  <DealSteps stage={v.stage} />
                  <p className="text-sm"><span className="text-slate-500">{v.action.who === 'customer' ? '次にやること：' : ''}</span><b>{v.action.title}</b></p>
                  {due && <p className="text-sm font-bold text-red-700">{due.label}：{due.text}（{due.note}）</p>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-sm text-slate-600">個人間の売買のお取引は、<Link href="/dashboard/cases" className="font-bold underline">取引・案件</Link>からご確認ください。</p>
    </div>
  );
}
