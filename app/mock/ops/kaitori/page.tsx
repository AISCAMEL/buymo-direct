import { OpsFrame, OPS, StatusTag, yen } from '@/components/OpsMock';
import { KaitoriSimulator } from '@/components/ops/KaitoriSimulator';
import { ARRIVAL_CHECKLIST, CLAIM_WINDOW, DEPOSIT_CAP_RATE, FINAL_PAYMENT_BUSINESS_DAYS, KAITORI_CANCEL, KAITORI_STAGES, MILEAGE_MINOR_LIMIT_KM, requiredDocs } from '@/lib/ops/kaitori-contract';

export const dynamic = 'force-static';
export const metadata = { title: 'BUYMO買取の契約ルール｜BUYMO（法務確認前）', robots: { index: false, follow: false } };

export default function KaitoriRules() {
  const values = [
    { k: 'キャンセルの事務手数料（契約後・引渡し前）', v: `${yen(KAITORI_CANCEL.adminFee.value)}＋発生済み実費`, s: 'decided' as const, n: `決定 ${KAITORI_CANCEL.decidedAt}` },
    { k: '手付金の上限', v: `売買代金の半分（${DEPOSIT_CAP_RATE.value * 100}%）`, s: 'decided' as const, n: '2026-12-17確定。あくまで上限で、通常はこれより低く抑える' },
    { k: '最終入金の期限', v: `名義変更の確認から${FINAL_PAYMENT_BUSINESS_DAYS.value}営業日以内`, s: 'tentative' as const },
    { k: '申告相違を通知できる期間', v: `到着から${CLAIM_WINDOW.normalBusinessDays.value}営業日（重大・隠れたものは${CLAIM_WINDOW.hiddenMajorMonths.value}か月）`, s: 'legal' as const },
    { k: '走行距離の「軽微」の境目', v: `${MILEAGE_MINOR_LIMIT_KM.value.toLocaleString()}km未満`, s: 'tentative' as const },
  ];
  const docs = requiredDocs({ vehicle: 'regular', owner: 'individual', addressChanged: true, ownershipRetained: true });
  return (
    <OpsFrame current={`${OPS}/kaitori`} title="BUYMO買取の契約ルール" lead="「見ずに買う」前提のため、契約時は払わず、書類→到着・現車確認→名義変更の確認後に入金します。値は docs/legal/01-kaitori.md と同じです。">
      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">決めた値・仮の値</h2>
        <ul className="flex flex-col gap-2">{values.map((x) => (
          <li key={x.k} className="card flex flex-col gap-1 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
            <span className="font-bold text-navy-800">{x.k}</span>
            <span className="flex flex-wrap items-center gap-2"><span>{x.v}</span><StatusTag s={x.s} />{x.n && <span className="text-xs text-slate-500">{x.n}</span>}</span>
          </li>))}
        </ul>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">段階と入金</h2>
        <ol className="flex flex-wrap gap-1.5 text-xs font-bold">{KAITORI_STAGES.map((s, i) => <li key={s.key} className={`rounded-full px-2.5 py-1 ${s.key === 'paid' ? 'bg-mustard-50 text-mustard-ink' : 'bg-navy-50 text-navy-700'}`}>{i + 1}. {s.label}</li>)}</ol>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">試算（キャンセル・手付金・申告相違・精算）</h2>
        <KaitoriSimulator />
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">現車確認チェックリスト（到着時）</h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[480px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="p-2.5">#</th><th className="p-2.5">項目</th><th className="p-2.5">記録</th></tr></thead>
          <tbody>{ARRIVAL_CHECKLIST.map((c, i) => <tr key={c.key} className="border-t border-slate-100"><td className="p-2.5">{i + 1}</td><td className="p-2.5 font-bold text-navy-800">{c.label}</td><td className="p-2.5 text-slate-600">{c.evidence}</td></tr>)}</tbody></table></div>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">必要書類（例：普通車・個人・住所変更あり・ローン残あり）</h2>
        <ul className="grid gap-2 sm:grid-cols-2">{docs.map((d) => <li key={d.key} className="card p-3 text-sm"><p className="font-bold text-navy-800">{d.label}</p>{d.note && <p className="text-xs text-slate-500">{d.note}</p>}</li>)}</ul>
      </section>
    </OpsFrame>
  );
}
