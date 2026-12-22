import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { contractsOfUser, contractsReady, jst } from '@/lib/contracts/service';
import { STATUS_LABEL } from '@/lib/contracts/templates';
import { STATUS_CLS } from '@/components/contracts/ContractRecord';

export const dynamic = 'force-dynamic';
export const metadata = { title: '契約書' };

export default async function MyContractsPage() {
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) redirect('/login?redirect=/dashboard/contracts');
  const ready = await contractsReady();
  const rows = ready ? await contractsOfUser(user) : [];
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">契約書</h1>
      <p className="text-sm text-slate-600">BUYMOの電子契約で交わした契約書です。いつでも見返して、印刷やPDFでの保存ができます。</p>
      {rows.length === 0 ? <p className="card p-8 text-center text-sm text-slate-500">契約書はまだありません。</p> : (
        <ul className="space-y-2">
          {rows.map((c) => (
            <li key={c.id}>
              <Link href={`/contracts/${c.id}`} className="card flex flex-wrap items-center gap-2 p-4 hover:bg-slate-50">
                <span className={`rounded px-2 py-0.5 text-xs font-bold ${STATUS_CLS[c.status]}`}>{STATUS_LABEL[c.status]}</span>
                <span className="font-bold">{c.title}</span>
                {c.status === 'sent' && !c.agreed && <span className="rounded bg-red-50 px-2 py-0.5 text-xs font-bold text-red-700">ご確認をお願いします</span>}
                <span className="w-full text-xs text-slate-500">{c.contract_no}・{jst(c.sent_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
