import Link from 'next/link';
import { createServiceClient } from '@/lib/supabase/service';
import { requireAdmin } from '@/lib/admin';
import { E_CONTRACTS_MIGRATION, contractsReady, jst, templateApprovals, type Contract } from '@/lib/contracts/service';
import { CONTRACT_TYPES, STATUS_LABEL, TEMPLATES, isContractType, type ContractStatus } from '@/lib/contracts/templates';
import { STATUS_CLS } from '@/components/contracts/ContractRecord';
import { TemplateSwitch } from '@/components/contracts/AdminContractForms';

export const dynamic = 'force-dynamic';
const STATUSES = Object.keys(STATUS_LABEL) as ContractStatus[];
const PAGE = 50;

export default async function AdminContractsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; type?: string; p?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const svc = createServiceClient();
  if (!(await contractsReady(svc))) {
    return (<div className="space-y-3"><h1 className="text-2xl font-black">電子契約</h1><p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm font-bold text-amber-800">準備中です。データベースの更新（{E_CONTRACTS_MIGRATION}）が済むと使えます。それまで、取引はこれまでの流れのまま動きます。</p></div>);
  }
  // 検索の記号は取り除く（検索条件の書き換えを防ぐ）
  const q = (sp.q ?? '').normalize('NFKC').replace(/[%_,()\\"'*:]/g, ' ').trim().slice(0, 60);
  const status = STATUSES.find((s) => s === sp.status);
  const type = isContractType(sp.type) ? sp.type : undefined;
  const page = Math.max(1, Math.min(1000, Number(sp.p) || 1));
  let ids: string[] | null = null;
  if (q) {
    const [a, b] = await Promise.all([
      svc.from('e_contract_parties').select('contract_id').or(`name.ilike.%${q}%,email.ilike.%${q}%`).limit(300),
      svc.from('e_contracts').select('id').or(`contract_no.ilike.%${q}%,body.ilike.%${q}%`).limit(300),
    ]);
    ids = [...new Set([...(a.data ?? []).map((x) => x.contract_id as string), ...(b.data ?? []).map((x) => x.id as string)])].slice(0, 300);
  }
  let query = svc.from('e_contracts').select('id, contract_no, type, status, is_test, title, created_at, sent_at, completed_at', { count: 'exact' }).order('created_at', { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  if (status) query = query.eq('status', status);
  if (type) query = query.eq('type', type);
  if (ids) query = query.in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']);
  const { data, count, error } = await query;
  const rows = (data ?? []) as Contract[];
  const { data: ps } = rows.length ? await svc.from('e_contract_parties').select('contract_id, name').in('contract_id', rows.map((r) => r.id)) : { data: [] };
  const names = (id: string) => ((ps ?? []) as { contract_id: string; name: string }[]).filter((p) => p.contract_id === id).map((p) => p.name).join('・');
  const ap = await templateApprovals(svc);
  const link = (o: Record<string, string>) => `/admin/contracts?${new URLSearchParams({ ...(q && { q }), ...(status && { status }), ...(type && { type }), ...o })}`;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-black">電子契約</h1>
      <div className="flex flex-wrap gap-2">
        {CONTRACT_TYPES.filter((t) => t !== 'c2c_escrow').map((t) => <Link key={t} href={`/admin/contracts/new?type=${t}`} className="btn-primary">{TEMPLATES[t].name}を作る</Link>)}
      </div>
      <p className="text-xs text-slate-500">個人間売買の契約書は、売主・買主が取引（エスクロー）の画面から作ります。</p>
      <form className="card flex flex-wrap items-end gap-2 p-4">
        <label className="min-w-[200px] flex-1"><span className="label">検索（名前・メール・契約番号・車名など）</span><input name="q" defaultValue={q} className="input" /></label>
        <label><span className="label">状態</span><select name="status" defaultValue={status ?? ''} className="input"><option value="">すべて</option>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></label>
        <label><span className="label">種類</span><select name="type" defaultValue={type ?? ''} className="input"><option value="">すべて</option>{CONTRACT_TYPES.map((t) => <option key={t} value={t}>{TEMPLATES[t].name}</option>)}</select></label>
        <button className="btn-outline">探す</button>
      </form>
      {error ? <p role="alert" className="text-sm font-bold text-red-700">一覧を読み込めませんでした。</p> : (
        <>
          <p className="text-sm text-slate-600">{count ?? 0} 件</p>
          <ul className="space-y-2" data-part="contract-list">
            {rows.map((c) => (
              <li key={c.id}><Link href={`/admin/contracts/${c.id}`} className="card flex flex-wrap items-center gap-2 p-4 text-sm hover:bg-slate-50">
                <span className={`rounded px-2 py-0.5 text-xs font-bold ${STATUS_CLS[c.status]}`}>{STATUS_LABEL[c.status]}</span>
                <b>{names(c.id)}</b><span>{c.title}</span><span className="ml-auto text-xs text-slate-500">{c.contract_no}・作成 {jst(c.created_at)}</span>
              </Link></li>
            ))}
          </ul>
          <div className="flex gap-3 text-sm">{page > 1 && <Link className="underline" href={link({ p: String(page - 1) })}>前の{PAGE}件</Link>}{(count ?? 0) > page * PAGE && <Link className="underline" href={link({ p: String(page + 1) })}>次の{PAGE}件</Link>}</div>
        </>
      )}
      <section className="card space-y-3 p-5">
        <h2 className="font-bold">契約書の文面</h2>
        <p className="text-sm text-slate-600">文面は弁護士の確認を受けていません。「実際の契約に使う」にするまでは、テスト契約だけ送れます。個人間売買を「実際の契約に使う」にすると、お支払いの前に売主・買主の同意と契約の完了が必要になります。</p>
        <ul className="space-y-2">{CONTRACT_TYPES.map((t) => <TemplateSwitch key={t} type={t} name={TEMPLATES[t].name} version={TEMPLATES[t].version} on={ap[t]?.version === TEMPLATES[t].version} notes={TEMPLATES[t].hqNotes ?? []} />)}</ul>
      </section>
    </div>
  );
}
