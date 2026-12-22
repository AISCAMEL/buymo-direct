import Link from 'next/link';
import type { Metadata } from 'next';
import { createServiceClient } from '@/lib/supabase/service';
import { IDENTITY_LABEL, contractsReady, identityStatus, loadForViewer, refreshContract } from '@/lib/contracts/service';
import { TEMPLATES } from '@/lib/contracts/templates';
import { ConsentForm } from '@/components/contracts/ConsentForm';
import { ContractRecord } from '@/components/contracts/ContractRecord';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '契約書の確認', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const svc = createServiceClient();
  let v = (await contractsReady(svc)) ? await loadForViewer(id, svc) : null;
  if (v && v.bundle.contract.status === 'agreed') { await refreshContract(id, svc); v = await loadForViewer(id, svc); }
  if (!v) {
    return (
      <div className="card mx-auto max-w-xl space-y-3 p-6">
        <h1 className="text-xl font-black">契約書を開けません</h1>
        <p className="text-sm">ご案内のメールにある最新のリンクから開くか、契約書の宛先と同じメールアドレスの会員でログインしてください。</p>
        <Link href={`/login?redirect=/contracts/${id}`} className="btn-primary">ログインする</Link>
      </div>
    );
  }
  const { bundle: b, viewer } = v;
  const { contract: c } = b;
  const agreed = b.consents.some((s) => s.party_id === viewer.party.id);
  const ident = await identityStatus(svc, c, viewer.party);
  const status = c.status === 'cancelled' ? 'この契約書は取り消されました。'
    : c.status === 'completed' ? '契約が完了しました。控えとして保存・印刷できます。'
      : agreed ? (c.type === 'c2c_escrow' ? 'ご同意を受け付けました。お相手の同意と、お二人の本人確認がそろうと、契約が完了します。' : 'ご同意を受け付けました。BUYMOが内容と本人確認を確かめ、承諾すると契約が完了します。')
        : '内容を最後までお読みのうえ、よろしければ同意をお願いします。';
  // 買取の契約は、契約 → 引渡し → 支払いの専用画面へ戻れるようにする（開けるのは本人だけ）
  const dealId = c.type === 'kaitori' && c.source_ref?.startsWith('inquiries:') ? `/deal/${c.source_ref.slice('inquiries:'.length)}` : null;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-xl font-black sm:text-2xl">{c.title}</h1>
      <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm font-bold" role="status">{status}</p>
      <div className={`rounded-xl border px-4 py-3 text-sm ${ident === 'verified' ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`} data-part="identity">
        <p className="font-bold">{IDENTITY_LABEL[ident]}</p>
        {ident !== 'verified' && c.status !== 'cancelled' && (
          <p>本人確認が済むまで、契約は完了しません。{viewer.via === 'login' ? <Link href="/dashboard/kyc" className="font-bold underline">本人確認へ進む</Link> : '会員でない方は、担当者が本人確認の方法をご案内します。'}</p>
        )}
      </div>
      {!agreed && c.status === 'sent'
        ? <ConsentForm id={c.id} body={c.body} bodySha256={c.body_sha256} checks={TEMPLATES[c.type].checks(c.fields)} />
        : <div className="whitespace-pre-wrap break-words rounded-xl border border-slate-300 bg-white p-4 text-sm leading-relaxed">{c.body}</div>}
      <ContractRecord b={b} ownPartyId={viewer.party.id} />
      <div className="flex flex-wrap gap-3">
        <a href={`/contracts/${c.id}/document`} className="btn-outline" target="_blank" rel="noreferrer">印刷・PDFで保存する</a>
        {dealId && <Link href={dealId} className="btn-outline">引渡し・支払いの進み具合へ</Link>}
        {c.escrow_id && viewer.via === 'login' && <Link href={`/escrow/${c.escrow_id}`} className="btn-outline">取引の画面へ</Link>}
      </div>
    </div>
  );
}
