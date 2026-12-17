import { OpsFrame, OPS } from '@/components/OpsMock';
import { SAMPLE_PARTNERS, PARTNER_TIER_LABEL, BILLING_LABEL, SWITCH_STATE_LABEL, billingState, hasFixedFee, canReceiveInquiry } from '@/lib/ops/partner-account';
import { buildLedger, monthlyStatement, amountLabel, STATEMENT_LABEL, DUNNING, SAMPLE_INQUIRIES } from '@/lib/ops/inquiry-ledger';
import { INQUIRY_RULES, VERDICT_LABEL } from '@/lib/ops/listing-inquiry';
import { jpDateTime } from '@/lib/ops/sample-date';

export const dynamic = 'force-static';
export const metadata = { title: '事業者の状態と成果課金台帳（モック）｜BUYMO', robots: { index: false, follow: false } };

const SCR = { pending: '審査中', docs_missing: '不足書類', approved: '通過', rejected: '見送り' } as const;
const NOW = new Date('2026-12-17T12:00:00+09:00');

export default function BillingMock() {
  const ledger = buildLedger(SAMPLE_INQUIRIES, SAMPLE_PARTNERS);
  const st = monthlyStatement(ledger, 'P-003', '2026-12', NOW);
  const skipped = SAMPLE_INQUIRIES.filter((q) => !ledger.some((e) => e.inquiryId === q.id));
  return (
    <OpsFrame current={`${OPS}/billing`} title="事業者の状態と成果課金台帳" lead="区分・審査・切替・課金の状態と、問い合わせごとの成果課金の台帳（記録・重複・無効・申立て期限・月次・未払い）。単価・加盟店の費用は未確定のため金額は出しません。本番の課金処理は変更していません。">
      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">事業者の状態（見本8件）</h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[780px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="p-2.5">店舗</th><th className="p-2.5">区分</th><th className="whitespace-nowrap p-2.5">審査</th><th className="whitespace-nowrap p-2.5">切替</th><th className="p-2.5">課金の状態</th><th className="p-2.5">固定費</th><th className="whitespace-nowrap p-2.5">問い合わせ</th></tr></thead>
          <tbody>{SAMPLE_PARTNERS.map((p) => <tr key={p.id} className="border-t border-slate-100"><td className="p-2.5 font-bold text-navy-800">{p.name}</td><td className="p-2.5">{PARTNER_TIER_LABEL[p.tier]}</td><td className="whitespace-nowrap p-2.5">{SCR[p.screening]}</td><td className="whitespace-nowrap p-2.5">{SWITCH_STATE_LABEL[p.switchState]}</td><td className="p-2.5">{BILLING_LABEL[billingState(p)]}</td><td className="p-2.5">{hasFixedFee(p) ? 'あり（額は未確定）' : 'なし'}</td><td className="p-2.5">{canReceiveInquiry(p) ? '受ける' : '受けない'}</td></tr>)}</tbody>
        </table></div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">成果課金台帳（見本店C・2026年12月）</h2>
        <p className="text-xs text-slate-500">重複：同じ連絡先から{INQUIRY_RULES.duplicateWindowDays.value}日以内／申立て：受け取りから{INQUIRY_RULES.disputeWindowDays.value}日以内（いずれも未確定の案）</p>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="p-2.5">問い合わせ</th><th className="p-2.5">受付</th><th className="p-2.5">判定</th><th className="p-2.5">課金</th><th className="p-2.5">申立て期限</th></tr></thead>
          <tbody>{ledger.filter((e) => e.shopId === 'P-003').map((e) => <tr key={e.inquiryId} className="border-t border-slate-100"><td className="p-2.5">{e.inquiryId}</td><td className="p-2.5">{jpDateTime(e.at)}</td><td className="p-2.5">{VERDICT_LABEL[e.verdict.reason]}</td><td className={`p-2.5 font-bold ${e.billable ? 'text-navy-800' : 'text-slate-400'}`}>{e.billable ? '対象' : '対象外'}</td><td className="p-2.5">{e.billable ? jpDateTime(e.disputeDeadline) : '—'}</td></tr>)}</tbody>
        </table></div>
        {skipped.length > 0 && <p className="text-xs text-slate-500">台帳に載せない問い合わせ：{skipped.map((q) => q.id).join('・')}（無料登録・同意前・未払い停止の店には問い合わせを出さない）</p>}
      </section>

      <div className="grid items-start gap-3 md:grid-cols-2">
        <section className="card flex flex-col gap-2 p-4 text-sm" data-statement>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <h3 className="font-black text-navy-800">月次の集計（{st.month}）</h3>
            <span className="text-xs font-bold text-slate-500">{STATEMENT_LABEL[st.state]}</span>
          </div>
          <dl className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {[['課金対象', st.billable], ['対象外', st.free], ['上限超え', st.overCap], ['申立て中', st.disputesOpen]].map(([k, n]) => (
              <div key={k} className="rounded-lg bg-slate-50 px-2 py-1.5"><dt className="text-[11px] text-slate-500">{k}</dt><dd className="font-black tabular-nums text-navy-800">{n}件</dd></div>
            ))}
          </dl>
          <p>金額：<b>{amountLabel(st)}</b></p>
          <p className="text-xs text-slate-500">申立て期間中の問い合わせが残っている間は「集計中」。単価が決まるまで請求書は出しません。</p>
        </section>
        <section className="card flex flex-col gap-2 p-4 text-sm">
          <h3 className="font-black text-navy-800">未払いのときの流れ</h3>
          <ol className="flex flex-col gap-1">{DUNNING.map((d) => <li key={d.afterDays}><b>期限から{d.afterDays}日</b>：{d.action}</li>)}</ol>
          <p className="text-xs text-slate-500">最終の督促と掲載の停止は担当者が判断します（自動・AIでは行いません）。外部への送信はしていません。</p>
        </section>
      </div>
    </OpsFrame>
  );
}
