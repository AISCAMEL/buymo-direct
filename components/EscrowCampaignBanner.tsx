import Link from 'next/link';
import { getPricingConfig } from '@/lib/settings';
import { escrowFeeRuleOf } from '@/lib/pricing-config';
import { isEscrowFeeCampaignActive, campaignEndLabel } from '@/lib/escrow-fee';
import { formatYen } from '@/lib/format';

/** エスクロー手数料キャンペーンの告知（期間中かつ設定ONのときだけ表示）。 */
export async function EscrowCampaignBanner({ className = '' }: { className?: string }) {
  const cfg = await getPricingConfig();
  const rule = escrowFeeRuleOf(cfg);
  if (!isEscrowFeeCampaignActive(rule)) return null;
  const c = rule.campaign!;
  const pairs = rule.tiers.map((t, i) => `通常${formatYen(t.fee)}→${formatYen(c.tiers[i].fee)}`).join('／');
  return (
    <div className={className}>
    <Link href="/escrow" className="block rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-center transition hover:bg-rose-100" data-testid="escrow-campaign-banner">
      <p className="text-sm font-black text-rose-700">{c.name}：エスクロー手数料が半額（{campaignEndLabel(c)}まで）</p>
      <p className="mt-0.5 text-[11px] text-rose-700">買い手・売り手それぞれ {pairs}（税込）。名義変更代行・車庫証明代行は通常料金です。</p>
    </Link>
    </div>
  );
}
