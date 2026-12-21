import { buymoTasks, CUSTOMER_TASKS, ROLES_NOTE } from '@/lib/purchase-roles';
import { PRICING_DEFAULTS, type PricingConfig } from '@/lib/pricing-config';

/** エスクロー購入時の分担表（お客様がやること／BUYMOがやること）。 */
export function PurchaseRoles({ pricing = PRICING_DEFAULTS, compact = false }: { pricing?: PricingConfig; compact?: boolean }) {
  const buymo = buymoTasks(pricing);
  const title = compact ? 'text-xs font-black' : 'text-sm font-black';
  const body = compact ? 'text-[11px]' : 'text-sm';
  return (
    <div className="space-y-2" data-testid="purchase-roles">
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className={`${title} text-amber-800`}>お客様がやること</p>
          <ul className={`mt-1.5 space-y-1.5 ${body} text-slate-700`}>
            {CUSTOMER_TASKS.map((t) => (
              <li key={t.title}><span className="font-bold">・{t.title}</span>{!compact && <span className="block text-slate-600">{t.detail}</span>}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-navy-200 bg-navy-50 p-3">
          <p className={`${title} text-navy-800`}>BUYMOがやること</p>
          <ul className={`mt-1.5 space-y-1.5 ${body} text-slate-700`}>
            {buymo.map((t) => (
              <li key={t.title}><span className="font-bold">・{t.title}</span>{!compact && <span className="block text-slate-600">{t.detail}</span>}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className={`${compact ? 'text-[10px]' : 'text-xs'} font-bold text-amber-700`}>※ {ROLES_NOTE}</p>
    </div>
  );
}
