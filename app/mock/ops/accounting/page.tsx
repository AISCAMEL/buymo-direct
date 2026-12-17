import { OpsFrame, OPS, yen } from '@/components/OpsMock';
import { CsvDownload } from '@/components/ops/CsvDownload';
import { CHANNEL_LABEL, SAMPLE_RECORDS, grossProfit, monthly, outstanding, stock, toJournalCsv, totalCosts, yearly, daysInStock } from '@/lib/ops/accounting';

export const dynamic = 'force-static';
export const metadata = { title: '会計（車両ごとの損益）｜BUYMO（法務確認前）', robots: { index: false, follow: false } };
const TODAY = '2026-12-17';

export default function AccountingMock() {
  const y = yearly(SAMPLE_RECORDS, 2026);
  const months = monthly(SAMPLE_RECORDS, 2026).filter((m) => m.bought || m.sold);
  const o = outstanding(SAMPLE_RECORDS);
  const st = stock(SAMPLE_RECORDS, TODAY);
  const csv = toJournalCsv(SAMPLE_RECORDS);
  const kpi = [
    { t: '売上（年）', v: yen(y.salesTotal) }, { t: '粗利（年）', v: `${yen(y.grossProfit)}${y.marginRate != null ? `・${y.marginRate}%` : ''}` },
    { t: '販売台数 / 平均日数', v: `${y.sold}台 / ${y.avgDaysToSell ?? '—'}日` }, { t: '在庫（原価）', v: `${st.inStock.length}台・${yen(st.stockValue)}` },
  ];
  return (
    <OpsFrame current={`${OPS}/accounting`} title="会計（車両ごとの損益）" lead="いくらで買い、どこに出し、いくらで売れ、いくら残ったか。月次・年次、未入金・未払い、在庫日数、会計ソフト用のCSV。数値はすべてサンプルです。会計ソフトの代わりではなく、取込み用のデータを作る位置づけです。">
      <section className="grid grid-cols-2 gap-2 md:grid-cols-4">{kpi.map((k) => <div key={k.t} className="card card-accent p-3"><p className="text-xs font-bold text-slate-500">{k.t}</p><p className="text-lg font-black tabular-nums text-navy-800">{k.v}</p></div>)}</section>

      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">車両ごと</h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[760px] text-left text-sm tabular-nums">
          <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="p-2.5">車両</th><th className="p-2.5">仕入日</th><th className="p-2.5 text-right">仕入額</th><th className="p-2.5">出品先</th><th className="p-2.5 text-right">経費</th><th className="p-2.5 text-right">販売額</th><th className="p-2.5 text-right">粗利</th><th className="p-2.5 text-right">在庫日数</th></tr></thead>
          <tbody>{SAMPLE_RECORDS.map((v) => { const gp = grossProfit(v); return <tr key={v.id} className="border-t border-slate-100"><td className="p-2.5 font-bold text-navy-800">{v.name}</td><td className="p-2.5">{v.acquiredAt}</td><td className="p-2.5 text-right">{yen(v.purchasePrice)}</td><td className="p-2.5">{v.channel ? CHANNEL_LABEL[v.channel] : '—'}</td><td className="p-2.5 text-right">{yen(totalCosts(v))}</td><td className="p-2.5 text-right">{v.salePrice != null ? yen(v.salePrice) : '在庫'}</td><td className={`p-2.5 text-right font-bold ${gp != null && gp < 0 ? 'text-coral-700' : ''}`}>{gp != null ? yen(gp) : '—'}</td><td className={`p-2.5 text-right ${daysInStock(v, TODAY) > 60 && !v.soldAt ? 'font-bold text-coral-700' : ''}`}>{daysInStock(v, TODAY)}日</td></tr>; })}</tbody></table></div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">月次（2026年）</h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[620px] text-left text-sm tabular-nums">
          <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="p-2.5">月</th><th className="p-2.5 text-right">仕入</th><th className="p-2.5 text-right">仕入額</th><th className="p-2.5 text-right">販売</th><th className="p-2.5 text-right">売上</th><th className="p-2.5 text-right">粗利</th></tr></thead>
          <tbody>{months.map((m) => <tr key={m.period} className="border-t border-slate-100"><td className="p-2.5">{m.period}</td><td className="p-2.5 text-right">{m.bought}台</td><td className="p-2.5 text-right">{yen(m.purchaseTotal)}</td><td className="p-2.5 text-right">{m.sold}台</td><td className="p-2.5 text-right">{yen(m.salesTotal)}</td><td className="p-2.5 text-right font-bold">{yen(m.grossProfit)}</td></tr>)}</tbody></table></div>
      </section>

      <div className="grid gap-3 md:grid-cols-2">
        <section className="card p-4 text-sm"><h3 className="font-black text-navy-800">未入金（売ったがまだ入っていない）</h3><ul className="mt-1">{o.receivables.map((r) => <li key={r.id} className="flex justify-between border-b border-slate-100 py-1"><span>{r.name}（{r.since}〜）</span><span className="tabular-nums">{yen(r.amount)}</span></li>)}</ul><p className="mt-1 font-black">計 {yen(o.receivableTotal)}</p></section>
        <section className="card p-4 text-sm"><h3 className="font-black text-navy-800">未払い（買取代金・経費）</h3><ul className="mt-1">{o.payables.map((r) => <li key={r.id + r.kind} className="flex justify-between border-b border-slate-100 py-1"><span>{r.name}・{r.kind}</span><span className="tabular-nums">{yen(r.amount)}</span></li>)}</ul><p className="mt-1 font-black">計 {yen(o.payableTotal)}</p></section>
      </div>

      <section className="card cta-strong flex flex-col gap-2 p-4 text-sm">
        <h3 className="font-black text-navy-800">会計ソフトへの取込み</h3>
        <p>取引日・区分・勘定科目（案）・金額・車両・摘要の形式です。勘定科目は税理士と確認して決めてください（【要税理士】）。freee会計・マネーフォワード・弥生のCSV取込みに合わせた列の並べ替えは、お使いのソフトが決まってから対応します。</p>
        <CsvDownload csv={csv} filename="buymo-journal-sample.csv" />
      </section>
    </OpsFrame>
  );
}
