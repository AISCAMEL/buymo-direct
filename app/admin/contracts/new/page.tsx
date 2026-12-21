import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { contractsReady, templateApproved } from '@/lib/contracts/service';
import { prefillFrom } from '@/lib/contracts/prefill';
import { TEMPLATES, isContractType, renderContract } from '@/lib/contracts/templates';
import { ContractForm } from '@/components/contracts/AdminContractForms';

export const dynamic = 'force-dynamic';

export default async function NewContractPage({ searchParams }: { searchParams: Promise<{ type?: string; from?: string; preview?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const svc = createServiceClient();
  if (!isContractType(sp.type) || !(await contractsReady(svc))) redirect('/admin/contracts');
  const t = TEMPLATES[sp.type];
  if (sp.preview || sp.type === 'c2c_escrow') {
    // 差し込む項目を〔 〕で見せる（金額の欄は 0 になる）
    const blank = Object.fromEntries(t.fields.map((d) => [d.key, d.kind === 'yen' ? '0' : `〔${d.label}〕`]));
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-black">文面の確認：{t.name}</h1>
        <p className="text-sm text-slate-600">〔 〕と「0円」のところに、契約ごとの内容が入ります。手付金がある場合は、手付金の条文が追加されます。版：{t.version}</p>
        <pre className="card whitespace-pre-wrap p-5 font-sans text-sm leading-relaxed">{renderContract(sp.type, blank, false).body}</pre>
        <Link href="/admin/contracts" className="btn-outline">一覧へ戻る</Link>
      </div>
    );
  }
  const [pre, canReal] = await Promise.all([prefillFrom(svc, sp.type, sp.from ?? null), templateApproved(sp.type, svc)]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-black">{t.name}を作る</h1>
      {pre.label && <div className="rounded-lg bg-slate-100 p-3 text-sm"><b>{pre.label}から作成</b>{pre.note && <p className="whitespace-pre-wrap">{pre.note}</p>}</div>}
      {(t.hqNotes ?? []).map((n) => <p key={n} className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">注意：{n}</p>)}
      <ContractForm id={null} type={sp.type} defs={t.fields} initial={pre.fields} email={pre.email} isTest={!canReal} canReal={canReal} sourceRef={pre.label ? sp.from ?? null : null} />
    </div>
  );
}
