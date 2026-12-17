import Link from 'next/link';
import { OpsFrame, OPS, yen } from '@/components/OpsMock';
import { SAMPLE_CASES, TITLE_LABEL, formatSchedule } from '@/lib/ops/case-view';
import { KAITORI_STAGES } from '@/lib/ops/kaitori-contract';
import { judge, VERDICT_LABEL, disputeOpen, type Inquiry } from '@/lib/ops/listing-inquiry';
import { canAskReview } from '@/lib/ops/reviews';
import { SAMPLE_RECORDS, yearly, outstanding, stock } from '@/lib/ops/accounting';

export const dynamic = 'force-static';
export const metadata = { title: '店舗の画面（加盟店・掲載店）｜BUYMO（法務確認前）', robots: { index: false, follow: false } };

const NOW = new Date('2026-12-17T12:00:00+09:00');
const TODAY = '2026-12-17';
const INQS: Inquiry[] = [
  { id: 'Q-1', shopId: 'S', channel: 'form', contact: 'sample1@example.com', body: '在庫の軽自動車について見積りをお願いします', at: '2026-12-10T10:00:00+09:00' },
  { id: 'Q-2', shopId: 'S', channel: 'chat', contact: 'Sample1@Example.com', body: '先日の件、来店できます', at: '2026-12-14T10:00:00+09:00' },
  { id: 'Q-3', shopId: 'S', channel: 'phone_tap', contact: '090-0000-0000', body: '（電話ボタン）', at: '2026-12-15T09:00:00+09:00' },
  { id: 'Q-4', shopId: 'S', channel: 'form', contact: 'sample2@example.com', body: '広告掲載のご提案です', at: '2026-12-16T09:00:00+09:00', isSolicitation: true },
  { id: 'Q-5', shopId: 'S', channel: 'reservation', contact: '080-0000-0000', body: '土曜に来店予約', at: '2026-12-16T15:00:00+09:00' },
];
const DONE = [
  { id: 'K-SAMPLE-3', name: 'サンプル：SUV', completedAt: new Date('2026-12-15T09:00:00+09:00'), asked: 0, reviewed: false },
  { id: 'D-SAMPLE-9', name: 'サンプル：コンパクト', completedAt: new Date('2026-12-01T09:00:00+09:00'), asked: 1, reviewed: false },
  { id: 'D-SAMPLE-8', name: 'サンプル：軽トラ', completedAt: new Date('2026-12-16T20:00:00+09:00'), asked: 0, reviewed: false },
];

export default function ShopMock() {
  const cases = Object.values(SAMPLE_CASES);
  const y = yearly(SAMPLE_RECORDS, 2026);
  const o = outstanding(SAMPLE_RECORDS);
  const st = stock(SAMPLE_RECORDS, TODAY);
  const stats = [
    { t: '対応中の案件', v: `${cases.filter((c) => c.stage !== 'closed').length}件` },
    { t: '書類が足りない', v: `${cases.filter((c) => c.docs.some((d) => d.state === 'missing' || d.state === 'ng')).length}件` },
    { t: '名義変更の遅れ', v: `${cases.filter((c) => c.title.state === 'delayed').length}件` },
    { t: '未入金（売上）', v: yen(o.receivableTotal) },
  ];
  return (
    <OpsFrame current={`${OPS}/shop`} title="店舗の画面（加盟店・掲載店）" lead="店舗が「今日だれに電話し、どこへ引取に行き、何が止まっているか」を一目で見る画面の見本です。数値はすべてサンプルです。">
      <section className="grid grid-cols-2 gap-2 md:grid-cols-4" aria-label="要約">{stats.map((s) => <div key={s.t} className="card card-accent p-3"><p className="text-xs font-bold text-slate-500">{s.t}</p><p className="text-xl font-black tabular-nums text-navy-800">{s.v}</p></div>)}</section>

      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">今日・明日の予定</h2>
        <ul className="flex flex-col gap-2 text-sm">
          {cases.filter((c) => c.callAt).map((c) => <li key={`c${c.id}`} className="card p-3"><b>電話</b> {formatSchedule(c.callAt)}・{c.vehicle}（{c.id}）</li>)}
          {cases.filter((c) => c.pickupAt).map((c) => <li key={`p${c.id}`} className="card p-3"><b>引取</b> {formatSchedule(c.pickupAt)}・{c.vehicle}（{c.id}）・陸送の手配済み</li>)}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">案件の状況</h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="p-2.5">案件</th><th className="p-2.5">段階</th><th className="p-2.5">書類</th><th className="p-2.5">名義変更</th><th className="p-2.5">入金</th></tr></thead>
          <tbody>{cases.map((c) => {
            const miss = c.docs.filter((d) => d.state === 'missing' || d.state === 'ng').length;
            return <tr key={c.id} className="border-t border-slate-100"><td className="p-2.5"><b>{c.id}</b><br /><span className="text-xs text-slate-500">{c.vehicle}</span></td><td className="p-2.5">{KAITORI_STAGES.find((s) => s.key === c.stage)?.label}</td><td className={`p-2.5 ${miss ? 'font-bold text-coral-700' : ''}`}>{miss ? `不足${miss}点` : 'そろった'}</td><td className={`p-2.5 ${c.title.state === 'delayed' ? 'font-bold text-coral-700' : ''}`}>{TITLE_LABEL[c.title.state]}</td><td className="p-2.5">{c.payment.paidAt ? `支払済 ${c.payment.paidAt}` : c.payment.scheduledAt ? `予定 ${c.payment.scheduledAt}` : '名義変更待ち'}</td></tr>;
          })}</tbody></table></div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">問い合わせ（掲載店）と課金の判定</h2>
        <p className="text-xs text-slate-500">料金は問い合わせごとの成果課金（2026-12-17決定・成約手数料なし）。単価は審査後に個別案内のため、ここには表示しません。重複は30日以内・申立ては7日以内（いずれも仮）。</p>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[620px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="p-2.5">受付</th><th className="p-2.5">経路</th><th className="p-2.5">内容</th><th className="p-2.5">判定</th><th className="p-2.5">申立て</th></tr></thead>
          <tbody>{INQS.map((q) => {
            const v = judge(q, INQS.filter((e) => new Date(e.at) < new Date(q.at)));
            return <tr key={q.id} className="border-t border-slate-100" data-inquiry={q.id} data-billable={v.billable}><td className="p-2.5">{q.at.slice(5, 10)}</td><td className="p-2.5">{{ form: 'フォーム', reservation: '来店予約', chat: 'チャット', phone_tap: '電話ボタン' }[q.channel]}</td><td className="p-2.5">{q.body}</td><td className={`p-2.5 font-bold ${v.billable ? 'text-navy-800' : 'text-slate-500'}`}>{VERDICT_LABEL[v.reason]}</td><td className="p-2.5">{v.billable && disputeOpen(q.at, NOW) ? <span className="btn-outline pointer-events-none px-2 py-1 text-xs">無効の申立て</span> : '—'}</td></tr>;
          })}</tbody></table></div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">口コミの依頼</h2>
        <ul className="flex flex-col gap-2 text-sm">{DONE.map((d) => { const e = canAskReview({ completedAt: d.completedAt, now: NOW, asked: d.asked, reviewed: d.reviewed }); return <li key={d.id} className="card flex flex-wrap items-center justify-between gap-2 p-3"><span><b>{d.id}</b> {d.name}</span>{e.ok ? <span className="btn-mustard pointer-events-none px-3 py-1 text-xs">{e.reminder ? 'もう一度お願いする' : '口コミをお願いする'}（モック）</span> : <span className="text-xs text-slate-500">{e.reason}</span>}</li>; })}</ul>
      </section>

      <section className="card cta-strong flex flex-col gap-2 p-4 text-sm">
        <h2 className="font-black text-navy-800">会計の要約（2026年・サンプル）</h2>
        <p>販売 {y.sold}台・売上 {yen(y.salesTotal)}・粗利 {yen(y.grossProfit)}{y.marginRate != null && `（${y.marginRate}%）`}・平均 {y.avgDaysToSell ?? '—'}日で販売</p>
        <p>在庫 {st.inStock.length}台（60日超 {st.over60}台）・未入金 {yen(o.receivableTotal)}・未払い {yen(o.payableTotal)}</p>
        <Link href={`${OPS}/accounting`} className="btn-outline w-fit text-sm">会計の画面へ</Link>
      </section>
    </OpsFrame>
  );
}
