import Link from 'next/link';
import Image from 'next/image';
import { PlusCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import type { ViewerAccess } from '@/lib/viewer';
import { unreadConversationIds } from '@/lib/unread';
import { pendingReviewCount } from '@/lib/pendingReviews';
import { PushNotificationManager } from '@/components/PushNotificationManager';
import { NotificationBell } from '@/components/NotificationBell';
import { UserMenu } from '@/components/UserMenu';

export async function Header({ viewer }: { viewer: ViewerAccess }) {
  const supabase = await createClient();
  const userId = viewer.userId;

  const unreadCount = userId ? (await unreadConversationIds(supabase, userId)).size : 0;
  const pendingReviews = userId ? await pendingReviewCount(supabase, userId) : 0;

  const { count: pendingEscrows } = userId
    ? await supabase
        .from('escrow_transactions')
        .select('*', { count: 'exact', head: true })
        .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
        .not('status', 'in', '(completed,cancelled,disputed)')
    : { count: 0 };

  const { isAdmin, isDealer, businessTrack, buybackOpen, skillTrack } = viewer;
  // ログイン済みの一般会員には加盟店募集を出さない（フッターと同じ考え方）。
  const hideBiz = viewer.loggedIn && !businessTrack;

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
          {userId ? (
            <>
              <NotificationBell userId={userId} />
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
