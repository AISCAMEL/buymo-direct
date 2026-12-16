import { BadgeCheck, Building2, Store, User } from 'lucide-react';
import { SELLER_CLASS_BADGE_CLS, SELLER_CLASS_LABEL, type SellerClass } from '@/lib/shop-class';

const ICON = { franchise: BadgeCheck, listing: Store, direct: Building2, user: User } as const;

/** 店舗・出品者の区分バッジ（BUYMO加盟店／BUYMO掲載店／BUYMO直営／個人）。 */
export function ShopClassBadge({ cls, suffix = '', size = 'md' }: { cls: SellerClass; suffix?: string; size?: 'sm' | 'md' }) {
  const Icon = ICON[cls];
  const s = size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';
  return (
    <span data-seller-class={cls} className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full font-black shadow-sm ${s} ${SELLER_CLASS_BADGE_CLS[cls]}`}>
      <Icon className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden />
      {SELLER_CLASS_LABEL[cls]}{suffix}
    </span>
  );
}
