import { franchiseInitialCosts, franchiseMonthlyBreakdown, PRICING_DEFAULTS, type PricingConfig } from '@/lib/pricing-config';

const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`;
const NOTE = {
  joining: '初回のみ',
  training: '福島本社で3日間・1名分',
  support: '開業の準備を本部がサポートするための費用',
  deposit: 'お預かりするお金です。扱いは契約書でご確認ください',
} as const;

/** FC加盟の費用（税込の内訳・合計と月額）。/fc・/franchise・/seminar で共通。/lp/fc の費用表と同じ金額。 */
export function FranchiseCosts({ cfg = PRICING_DEFAULTS }: { cfg?: PricingConfig }) {
  const c = franchiseInitialCosts(cfg);
  const m = franchiseMonthlyBreakdown(cfg);
  return (
    <div data-part="franchise-costs">
      <dl className="divide-y divide-slate-100 text-sm">
        {c.rows.map((r) => (
          <div key={r.key} className="flex items-start justify-between gap-4 py-2.5">
            <dt className="min-w-0">
              <span className="font-bold text-slate-800">{r.label}</span>
              <span className="block text-xs text-slate-500">{NOTE[r.key]}</span>
            </dt>
            <dd className="shrink-0 text-right">
              <span className="font-black tabular-nums text-slate-800">{yen(r.amount)}</span><span className="text-xs text-slate-500">（税込）</span>
              {r.exclTax !== null && <span className="block text-xs text-slate-500">税別 {yen(r.exclTax)}</span>}
            </dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-4 rounded-lg bg-gold-50 px-3 py-3">
          <dt className="font-black text-navy-800">加盟時の合計</dt>
          <dd className="shrink-0 text-right"><span className="text-xl font-black tabular-nums text-navy-800">{yen(c.total)}</span><span className="text-xs text-slate-600">（税込）</span></dd>
        </div>
        <div className="flex items-start justify-between gap-4 py-2.5">
          <dt className="min-w-0"><span className="font-bold text-slate-800">月額</span><span className="block text-xs text-slate-500">システム利用料 {yen(m.system)}を含む</span></dt>
          <dd className="shrink-0 text-right"><span className="font-black tabular-nums text-slate-800">{yen(m.total)}</span><span className="text-xs text-slate-500">（税別）</span></dd>
        </div>
      </dl>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-slate-500">
        <li>このほかに、車を買い取る資金として300万〜500万円が必要です</li>
        <li>出品料・成約手数料は、1台ごとに別途かかります</li>
      </ul>
    </div>
  );
}
