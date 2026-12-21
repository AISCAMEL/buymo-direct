'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { approveTemplateAction, cancelAction, completeAction, copyAction, identityAction, resendAction, saveContract, sendAction, type Res } from '@/app/admin/contracts/actions';
import type { FieldDef } from '@/lib/contracts/templates';

function useAct() {
  const router = useRouter();
  const [res, setRes] = useState<Res | null>(null);
  const [pending, start] = useTransition();
  const go = (fn: () => Promise<Res>, done?: (r: Res) => void) => start(async () => {
    const r = await fn().catch((): Res => ({ error: '通信できませんでした。もう一度お試しください。' }));
    setRes(r);
    if (!r.error) { if (done) done(r); router.refresh(); }
  });
  return { res, pending, go };
}

const MAIL: Record<string, string> = { sent: 'メールを送りました', off: 'メールは送っていません（テスト環境か、メールの設定がまだです）', failed: 'メールを送れませんでした', none: 'メールの宛先がありません' };

function Notice({ res }: { res: Res | null }) {
  if (!res) return null;
  return (
    <div role={res.error ? 'alert' : 'status'} className={`rounded-lg border px-3 py-2 text-sm ${res.error ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
      <p className="font-bold">{res.error ?? res.ok}</p>
      {res.links?.map((l) => (
        <div key={l.url} className="mt-2" data-part="contract-link">
          <p>{l.party}：{MAIL[l.mail] ?? l.mail}</p>
          <p className="text-xs">本人だけに渡してください。この画面を閉じると、同じリンクは表示できません。</p>
          <code className="block break-all rounded bg-white p-2 text-xs">{l.url}</code>
        </div>
      ))}
    </div>
  );
}

export function ContractForm({ id, type, defs, initial, email: e0, isTest: t0, canReal, sourceRef }: { id: string | null; type: string; defs: FieldDef[]; initial: Record<string, string>; email: string; isTest: boolean; canReal: boolean; sourceRef: string | null }) {
  const router = useRouter();
  const [f, setF] = useState<Record<string, string>>(initial);
  const [email, setEmail] = useState(e0);
  const [isTest, setIsTest] = useState(t0);
  const { res, pending, go } = useAct();
  const set = (k: string) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <form className="card grid gap-4 p-5" onSubmit={(e) => { e.preventDefault(); go(() => saveContract({ id, type, fields: f, email, isTest, sourceRef }), (r) => { if (!id && r.id) router.push(`/admin/contracts/${r.id}`); }); }}>
      {!id && (
        <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm">
          <input type="checkbox" className="mt-0.5 h-5 w-5" checked={isTest} disabled={!canReal} onChange={(e) => setIsTest(e.target.checked)} />
          <span><b>テスト契約にする</b>（契約書に【導線テスト】と入り、効力はありません）{!canReal && <><br />この種類の文面は、まだ「実際の契約に使う」になっていないため、テスト契約だけ作れます。</>}</span>
        </label>
      )}
      {defs.map((d) => (
        <label key={d.key} className="block">
          <span className="label">{d.label}{d.required ? <span className="ml-1 text-xs text-red-600">必須</span> : <span className="ml-1 text-xs font-normal text-slate-500">任意</span>}</span>
          {d.kind === 'long'
            ? <textarea name={d.key} className="input" rows={3} value={f[d.key] ?? ''} onChange={set(d.key)} />
            : <input name={d.key} className="input" inputMode={d.kind === 'yen' ? 'numeric' : undefined} value={f[d.key] ?? ''} onChange={set(d.key)} />}
          {d.hint && <span className="text-xs text-slate-500">{d.hint}</span>}
        </label>
      ))}
      <label className="block"><span className="label">相手のメールアドレス（契約書のリンクと控えの送り先）</span><input name="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <Notice res={res} />
      <button className="btn-primary" disabled={pending}>{pending ? '保存しています…' : id ? '保存する' : '下書きを作る（まだ送りません）'}</button>
    </form>
  );
}

export function ContractControls({ id, status, isTest, operatorIsParty, hasConsent, parties }: { id: string; status: string; isTest: boolean; operatorIsParty: boolean; hasConsent: boolean; parties: { id: string; name: string; email: string | null; identityOk: boolean }[] }) {
  const { res, pending, go } = useAct();
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState('');
  const [note, setNote] = useState('');
  const waiting = parties.filter((p) => !p.identityOk);
  return (
    <section className="card space-y-4 p-5" data-part="contract-controls">
      <h2 className="font-bold">次にすること</h2>
      <Notice res={res} />
      {status === 'draft' && <button type="button" className="btn-primary" disabled={pending} onClick={() => { if (window.confirm(`${isTest ? '【テスト契約】' : ''}この内容で送付します。送付したあとは内容を直せません。よろしいですか？`)) go(() => sendAction(id)); }}>この内容で送付する</button>}
      {(status === 'sent' || status === 'agreed' || status === 'completed') && parties.map((p) => (
        <div key={p.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span>{p.name}（{p.email ?? 'メールなし'}）</span>
          <button type="button" className="btn-outline" disabled={pending} onClick={() => go(() => resendAction(id, p.id))}>リンクを作り直して送る</button>
        </div>
      ))}
      {(status === 'sent' || status === 'agreed') && waiting.length > 0 && (
        <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
          <p className="font-bold">本人確認を記録する</p>
          <p>会員は、本人確認の審査で承認されると自動で「済み」になります。会員でない方は、書類などで確かめたあとに記録してください。</p>
          <select className="input" value={method} onChange={(e) => setMethod(e.target.value)} aria-label="確認の方法">
            <option value="">確認の方法を選ぶ</option><option>運転免許証などの書類を確認</option><option>対面で本人と書類を確認</option><option>会社の書類と担当者を確認</option>
          </select>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="いつ・何を確認したか（書類の番号は書かない）" aria-label="本人確認のメモ" />
          {waiting.map((p) => <button key={p.id} type="button" className="btn-outline" disabled={pending} onClick={() => go(() => identityAction(id, p.id, method, note))}>{p.name} さんを「本人確認済み」にする</button>)}
        </div>
      )}
      {status === 'agreed' && operatorIsParty && <button type="button" className="btn-primary" disabled={pending || waiting.length > 0} onClick={() => { if (window.confirm('BUYMOとして承諾し、契約を完了にします。よろしいですか？')) go(() => completeAction(id)); }}>{waiting.length ? '本人確認が済むと完了にできます' : '承諾して契約を完了にする'}</button>}
      {hasConsent && <button type="button" className="btn-outline" disabled={pending} onClick={() => go(() => copyAction(id))}>控えをもう一度送る</button>}
      {status !== 'cancelled' && (
        <details className="text-sm"><summary className="cursor-pointer font-bold text-red-700">この契約書を取り消す</summary>
          <div className="mt-2 space-y-2">
            <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="理由（相手にも表示されます）" aria-label="取り消す理由" />
            <button type="button" className="btn-outline" disabled={pending} onClick={() => { if (window.confirm('取り消すと、元に戻せません。よろしいですか？')) go(() => cancelAction(id, reason)); }}>取り消す</button>
          </div>
        </details>
      )}
    </section>
  );
}

export function TemplateSwitch({ type, name, version, on, notes }: { type: string; name: string; version: string; on: boolean; notes: string[] }) {
  const { res, pending, go } = useAct();
  const [ok, setOk] = useState(false);
  return (
    <li className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm" data-template={type}>
      <p className="flex flex-wrap items-center gap-2"><b>{name}</b><span className={`rounded px-2 py-0.5 text-xs font-bold ${on ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>{on ? '実際の契約に使う' : 'テスト契約だけ'}</span><span className="text-xs text-slate-500">版：{version}</span><a className="underline" href={`/admin/contracts/new?type=${type}&preview=1`}>文面を見る</a></p>
      {notes.map((n) => <p key={n} className="text-xs text-amber-800">注意：{n}</p>)}
      <Notice res={res} />
      {on ? <button type="button" className="btn-outline" disabled={pending} onClick={() => go(() => approveTemplateAction(type, false, true))}>テスト契約だけに戻す</button> : (
        <div className="space-y-2">
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5 h-5 w-5" checked={ok} onChange={(e) => setOk(e.target.checked)} />この版の文面を確認し、実際の契約に使うことを決めました</label>
          <button type="button" className="btn-outline" disabled={pending || !ok} onClick={() => go(() => approveTemplateAction(type, true, ok))}>実際の契約に使う</button>
        </div>
      )}
    </li>
  );
}
