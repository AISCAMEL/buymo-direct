'use client';
import { useState } from 'react';
import {
  DEPOSIT_POLICY,
  KAITORI_STAGES, type KaitoriStage, customerCancel, checkDeposit, paymentGate, classifyDiscrepancy,
  DISCREPANCIES, type DiscrepancyKey, settle, depositCap,
} from '@/lib/ops/kaitori-contract';

const yen = (n: number) => `${Math.round(n).toLocaleString('ja-JP')}円`;
const num = (s: string) => Math.max(0, Number(s.replace(/[^\d]/g, '')) || 0);

export function KaitoriSimulator() {
  const [price, setPrice] = useState('800000');
  const [deposit, setDeposit] = useState('0');
  const [stage, setStage] = useState<KaitoriStage>('contracted');
  const [costs, setCosts] = useState('0');
  const [adj, setAdj] = useState('0');
  const [keys, setKeys] = useState<DiscrepancyKey[]>([]);
  const [intent, setIntent] = useState(false);

  const p = num(price), d = num(deposit), c = num(costs), a = num(adj);
  const cancel = customerCancel(stage, c);
  const dep = checkDeposit(p, d);
  const gate = paymentGate(stage);
  const disc = classifyDiscrepancy(keys, intent);
  const s = settle({ price: p, deposit: d, adjustment: -a });
  const toggle = (k: DiscrepancyKey) => setKeys((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]));

  return (
    <div className="flex flex-col gap-4" data-simulator>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="label flex flex-col gap-1">売買代金（円）<input className="input" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <label className="label flex flex-col gap-1">手付金（円・上限 {yen(depositCap(p))}）<input className="input" inputMode="numeric" value={deposit} onChange={(e) => setDeposit(e.target.value)} /></label>
        <label className="label flex flex-col gap-1">いまの段階
          <select className="input" value={stage} onChange={(e) => setStage(e.target.value as KaitoriStage)}>
            {KAITORI_STAGES.map((st) => <option key={st.key} value={st.key}>{st.label}</option>)}
          </select>
        </label>
        <label className="label flex flex-col gap-1">発生済み実費（円・キャンセル時）<input className="input" inputMode="numeric" value={costs} onChange={(e) => setCosts(e.target.value)} /></label>
      </div>

      <p className="rounded-xl bg-mustard-50 p-3 text-xs leading-relaxed text-mustard-ink" data-deposit-policy>
        <b>手付金の方針（2026-12-17確定）</b>：{DEPOSIT_POLICY.cap}{DEPOSIT_POLICY.usual}{DEPOSIT_POLICY.checks}
      </p>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="card p-4 text-sm" data-out="cancel">
          <p className="font-black text-navy-800">お客様都合でキャンセルしたら</p>
          {cancel.allowed ? <p className="mt-1">{cancel.label}：<b>{yen(cancel.fee)}</b>{cancel.fee > 0 && `（事務手数料 ${yen(cancel.adminFee)}＋実費 ${yen(cancel.actualCosts)}）`}</p> : <p className="mt-1 font-bold text-coral-700">{cancel.label}</p>}
        </div>
        <div className="card p-4 text-sm" data-out="gate">
          <p className="font-black text-navy-800">入金の状態</p>
          <p className="mt-1">手付金：{gate.depositPayable ? '支払える段階' : 'まだ支払えない（書類確認の後）'}</p>
          <p>最終入金：{gate.finalPayable ? '支払える段階（名義変更の確認済み）' : `待ち：${gate.waitingFor ?? '支払い済み'}`}</p>
          {dep.reason && <p className={`mt-1 font-bold ${dep.ok ? 'text-mustard-ink' : 'text-coral-700'}`}>{dep.reason}</p>}
        </div>
      </div>

      <fieldset className="card flex flex-col gap-2 p-4">
        <legend className="px-1 text-sm font-black text-navy-800">現車確認で見つかった相違</legend>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {(Object.keys(DISCREPANCIES) as DiscrepancyKey[]).map((k) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={keys.includes(k)} onChange={() => toggle(k)} />
              <span>{DISCREPANCIES[k].label}</span>
              <span className={`rounded px-1 text-[10px] font-black ${DISCREPANCIES[k].level === 'major' ? 'bg-coral-50 text-coral-700' : 'bg-slate-100 text-slate-600'}`}>{DISCREPANCIES[k].level === 'major' ? '重大' : '軽微'}</span>
            </label>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={intent} onChange={(e) => setIntent(e.target.checked)} />故意・虚偽の申告と判断した</label>
        <div className="rounded-xl bg-slate-50 p-3 text-sm" data-out="discrepancy">
          <p className="font-black">判定：{{ none: '相違なし', minor: '軽微', major: '重大', fraud: '故意・虚偽' }[disc.level]}</p>
          <ul className="mt-1 list-disc pl-5">{disc.actions.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
        <label className="label flex flex-col gap-1 sm:max-w-xs">価格調整（減額・円）<input className="input" inputMode="numeric" value={adj} onChange={(e) => setAdj(e.target.value)} /></label>
      </fieldset>

      <div className="card cta-strong p-4 text-sm" data-out="settle">
        <p className="font-black text-navy-800">精算（続行した場合）</p>
        <ul className="mt-1">{s.lines.map((l) => <li key={l.label} className="flex justify-between gap-3 border-b border-slate-100 py-1"><span>{l.label}</span><span className="tabular-nums">{yen(l.amount)}</span></li>)}</ul>
        <p className="mt-2 font-black">{s.payToCustomer > 0 ? `最終入金：${yen(s.payToCustomer)}` : s.customerOwes > 0 ? `お客様から返していただく額：${yen(s.customerOwes)}` : '精算額 0円'}</p>
      </div>
    </div>
  );
}
