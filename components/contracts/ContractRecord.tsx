import type { Bundle } from '@/lib/contracts/service';
import { IDENTITY_LABEL, jst } from '@/lib/contracts/service';
import { STATUS_LABEL, TEMPLATES } from '@/lib/contracts/templates';

export const STATUS_CLS: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-700', sent: 'bg-amber-100 text-amber-800', agreed: 'bg-blue-100 text-blue-800', completed: 'bg-emerald-100 text-emerald-800', cancelled: 'bg-slate-200 text-slate-600',
};

/** 契約の状態・同意の記録・改ざんの確認。相手の IP・端末は本部だけに見せる（full）。 */
export function ContractRecord({ b, full, ownPartyId }: { b: Bundle; full?: boolean; ownPartyId?: string }) {
  const { contract: c, parties, consents, verify } = b;
  const role = (r: string) => TEMPLATES[c.type].roles.find((x) => x.role === r)?.label ?? r;
  return (
    <section className="rounded-xl border border-slate-200 p-4 text-sm" data-part="contract-record">
      <h2 className="mb-2 font-bold">契約の記録</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-slate-500">契約番号</dt><dd>{c.contract_no}</dd>
        <dt className="text-slate-500">状態</dt><dd className="font-bold">{STATUS_LABEL[c.status]}{c.cancel_reason ? `（理由：${c.cancel_reason}）` : ''}</dd>
        <dt className="text-slate-500">送付</dt><dd>{jst(c.sent_at)}</dd>
        <dt className="text-slate-500">完了</dt><dd>{jst(c.completed_at)}</dd>
        <dt className="text-slate-500">文面の版</dt><dd>{c.template_version}</dd>
        <dt className="text-slate-500">改ざん検知コード</dt><dd className="break-all font-mono text-xs">{c.body_sha256}</dd>
        <dt className="text-slate-500">改ざんの確認</dt>
        <dd className={`font-bold ${verify.ok ? 'text-emerald-700' : 'text-red-700'}`} data-part="verify">{verify.ok ? '保存したときの内容と一致しています' : verify.problems.join('／')}</dd>
      </dl>
      <ul className="mt-3 space-y-2">
        {parties.map((p) => {
          const s = consents.find((x) => x.party_id === p.id);
          return (
            <li key={p.id} className="rounded-lg bg-slate-50 p-3">
              <p className="font-bold">{role(p.role)}：{p.name}</p>
              {s ? <p>同意：{s.typed_name}（{jst(s.agreed_at)}）　同意したときの本人確認：{IDENTITY_LABEL[s.identity_status as keyof typeof IDENTITY_LABEL] ?? s.identity_status}</p> : <p className="text-slate-500">まだ同意していません</p>}
              <p>本人確認：{p.identity_ok_at ? `済み（${jst(p.identity_ok_at)}${full && p.identity_method ? `・${p.identity_method}` : ''}）` : 'まだ済んでいません'}</p>
              {full && p.identity_note && <p className="text-xs text-slate-500">メモ：{p.identity_note}</p>}
              {s && (full || p.id === ownPartyId) && <p className="break-all text-xs text-slate-500">IPアドレス：{s.ip ?? '—'}　端末：{s.user_agent ?? '—'}　確認の方法：{s.via === 'login' ? 'ログイン' : 'メールのリンク'}</p>}
            </li>
          );
        })}
        {TEMPLATES[c.type].operatorIsParty && <li className="rounded-lg bg-slate-50 p-3"><p className="font-bold">BUYMO（合同会社アイズ）</p><p>{c.completed_at ? `承諾：${jst(c.completed_at)}` : <span className="text-slate-500">まだ承諾していません</span>}</p></li>}
      </ul>
    </section>
  );
}
