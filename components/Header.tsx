import Link from 'next/link';
import Image from 'next/image';
import { PlusCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { getDealerForUser } from '@/lib/dealer';
import { unreadConversationIds } from '@/lib/unread';
import { pendingReviewCount } from '@/lib/pendingReviews';
import { PushNotificationManager } from '@/components/PushNotificationManager';
import { NotificationBell } from '@/components/NotificationBell';
import { UserMenu } from '@/components/UserMenu';

export async function Header() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const unreadCount = user ? (await unreadConversationIds(supabase, user.id)).size : 0;
  const pendingReviews = user ? await pendingReviewCount(supabase, user.id) : 0;

  const { count: pendingEscrows } = user
    ? await supabase
        .from('escrow_transactions')
        .select('*', { count: 'exact', head: true })
        .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`)
        .not('status', 'in', '(completed,cancelled,disputed)')
    : { count: 0 };

  let isAdmin = false;
  let isDealer = false;
  let businessTrack = false;
  let buybackOpen = false;
  if (user) {
    const { data: prof } = await supabase.from('profiles').select('role, member_tier, account_type, business_kind').eq('id', user.id).maybeSingle();
    const p = prof as { role?: string; member_tier?: string; account_type?: string; business_kind?: string | null } | null;
    isAdmin = p?.role === 'admin';
    isDealer = (await getDealerForUser(user.id)) !== null;
    // 業者トラック（プロ・加盟店・有料会員・本部）だけに買取系を見せる。個人は対象外。
    businessTrack = p?.account_type === 'business' || isDealer || isAdmin || p?.member_tier === 'paid';
    // 買取加盟（全開放）：買取募集からの加盟・加盟店・有料会員・本部。
    buybackOpen = p?.business_kind === 'buyback' || isDealer || isAdmin || p?.member_tier === 'paid';
  }
  const skillTrack = businessTrack && !buybackOpen;
  // ログイン済みの一般会員には加盟店募集を出さない（フッターと同じ考え方）。
  const hideBiz = !!user && !businessTrack;

  return (
    <header className="site-header sticky top-0 z-40 border-b-[3px] border-mustard-500 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="flex shrink-0 items-center" aria-label="BUYMO ダイレクト トップへ">
          {/* 新ロゴ（public/brand/buymo-logo.png・透過、元画像 1089×559） */}
          <Image src="/brand/buymo-logo.png" alt="BUYMO" width={1089} height={559} priority sizes="96px" className="h-9 w-auto sm:h-11" />
        </Link>

        <nav className="flex items-center gap-0.5 sm:gap-2">
          {/* 表の4本柱：個人売買／買取査定／紹介する／加盟店募集 */}
          <Link href="/listings" className="hidden whitespace-nowrap rounded-lg px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100 sm:inline-block">
            個人売買
          </Link>
          <Link href="/listings/valuation" className="hidden whitespace-nowrap rounded-lg px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100 sm:inline-block">
            買取査定
          </Link>
          <Link href="/referral" className="hidden whitespace-nowrap rounded-lg px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100 md:inline-block">
            紹介する
          </Link>
          {/* 本部（管理者）には掲載店募集を出さない */}
          {!hideBiz && !isAdmin && (
            <Link href="/for-shops" className="hidden whitespace-nowrap rounded-lg px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100 lg:inline-block">
              掲載店募集
            </Link>
          )}
          {user ? (
            <>
              <NotificationBell userId={user?.id} />
              <Link href="/sell" className="btn-accent whitespace-nowrap">
                <PlusCircle className="h-4 w-4" /> 出品する
              </Link>
              <UserMenu
                unreadCount={unreadCount}
                pendingReviews={pendingReviews}
                pendingEscrows={pendingEscrows ?? 0}
                isAdmin={isAdmin}
                isDealer={isDealer}
                businessTrack={businessTrack}
                buybackOpen={buybackOpen}
                skillTrack={skillTrack}
              />
              <span className="hidden lg:block"><PushNotificationManager /></span>
            </>
          ) : (
            <>
              <Link href="/login" className="whitespace-nowrap rounded-lg px-2 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100 sm:px-3">
                ログイン
              </Link>
              <Link href="/listings/valuation" className="btn-primary whitespace-nowrap px-3 sm:px-4">
                無料で査定する
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
