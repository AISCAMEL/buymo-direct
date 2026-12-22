import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { IDENTITY_LABEL, contractsReady, identityStatus, jst, loadContract, refreshContract } from '@/lib/contracts/service';
import { TEMPLATES, fieldProblems } from '@/lib/contracts/templates';
import { ContractControls, ContractForm } from '@/components/contracts/AdminContractForms';
import { ContractRecord } from '@/components/contracts/ContractRecord';

export const dynamic = 'force-dynamic';
const EVENT: Record<string, string> = { created: '作成', edited: '内容を変更', sent: '送付', link: 'リンクを発行', agreed: '同意', all_agreed: '全員の同意がそろった', identity: '本人確認済みを記録', completed: '完了', cancelled: '取消', copy: '控えを送付' };

export default async function AdminContractPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const svc = createServiceClient();
  if (!(await contractsReady(svc))) notFound();
  let b = await loadContract(id, svc);
  if (!b) notFound();
  if (b.contract.status === 'sent' || b.contract.status === 'agreed') { await refreshContract(id, svc); b = (await loadContract(id, svc))!; }
  const { contract: c, parties } = b;
  const t = TEMPLATES[c.type];
  const ident = await Promise.all(parties.map((p) => identityStatus(svc, c, p)));
  const problems = c.status === 'draft' ? fieldProblems(c.type, c.fields) : [];
  return (
    <div className="space-y-5">
      <Link href="/admin/contracts" className="text-sm underline">電子契約の一覧</Link>
      <h1 className="text-xl font-black">{c.title}</h1>
      {problems.length > 0 && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm"><b>送付の前に入力してください</b><ul className="list-disc pl-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul></div>}
      {parties.map((p, i) => <p key={p.id} className="text-sm">{p.name}：<b>{IDENTITY_LABEL[ident[i]]}</b></p>)}
      <ContractControls id={c.id} status={c.status} isTest={c.is_test} operatorIsParty={t.operatorIsParty} hasConsent={b.consents.length > 0} parties={parties.map((p) => ({ id: p.id, name: p.name, email: p.email, identityOk: !!p.identity_ok_at }))} />
      {c.status === 'draft' && c.type !== 'c2c_escrow' && <details open={problems.length > 0}><summary className="cursor-pointer font-bold">内容を直す</summary><ContractForm key={c.updated_at} id={c.id} type={c.type} defs={t.fields} initial={c.fields} email={parties[0]?.email ?? ''} isTest={c.is_test} canReal sourceRef={null} /></details>}
      <ContractRecord b={b} full />
      <div className="card whitespace-pre-wrap break-words p-5 text-sm leading-relaxed" data-part="contract-body">{c.body}</div>
      {c.type === 'kaitori' && c.source_ref?.startsWith('inquiries:') && <Link href={`/admin/deals/${c.source_ref.slice('inquiries:'.length)}`} className="btn-outline mr-2">契約・引渡し・支払いの画面</Link>}
      <a href={`/contracts/${c.id}/document`} target="_blank" rel="noreferrer" className="btn-outline">印刷・PDFで保存する</a>
      <section className="card p-5 text-sm"><h2 className="mb-2 font-bold">記録（書き換えできません）</h2>
        <ol className="space-y-1">{b.events.map((e) => <li key={e.n}>{e.n}. {jst(e.at)}　{EVENT[e.type] ?? e.type}　<span className="text-slate-500">{e.actor}</span></li>)}</ol>
      </section>
    </div>
  );
}
