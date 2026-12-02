'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Search, PlusCircle, ClipboardCheck, LayoutDashboard } from 'lucide-react';

interface Props {
  unreadCount: number;
  userHref: string;
}

export function BottomNavLinks({ unreadCount, userHref }: Props) {
  const pathname = usePathname();

  function isActive(href: string) {
    if (href === '/') {
      return pathname === '/' || pathname.startsWith('/demo');
    }
    return pathname === href || pathname.startsWith(href + '/');
  }

  const activeClass = 'text-navy-600';
  const idleClass = 'text-slate-500 hover:text-navy-500';

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden">
      {/* ホーム */}
      <Link
        href="/"
        className={`flex flex-1 flex-col items-center gap-0.5 py-2 ${isActive('/') ? activeClass : idleClass}`}
      >
        <Home className="h-5 w-5" />
        <span className="text-[10px] font-bold">ホーム</span>
      </Link>

      {/* 検索 */}
      <Link
        href="/listings"
        className={`flex flex-1 flex-col items-center gap-0.5 py-2 ${isActive('/listings') && !isActive('/listings/valuation') ? activeClass : idleClass}`}
      >
        <Search className="h-5 w-5" />
        <span className="text-[10px] font-bold">探す</span>
      </Link>

      {/* 出品 */}
      <Link
        href="/sell"
        className="flex flex-1 flex-col items-center gap-0.5 py-2 text-accent-600 hover:text-accent-700"
      >
        <PlusCircle className="h-6 w-6" />
        <span className="text-[10px] font-bold">出品</span>
      </Link>

      {/* 査定 */}
      <Link
        href="/listings/valuation"
        className={`flex flex-1 flex-col items-center gap-0.5 py-2 ${isActive('/listings/valuation') ? activeClass : idleClass}`}
      >
        <ClipboardCheck className="h-5 w-5" />
        <span className="text-[10px] font-bold">査定</span>
      </Link>

      {/* マイページ */}
      <Link
        href={userHref}
        className={`flex flex-1 flex-col items-center gap-0.5 py-2 ${isActive('/dashboard') ? activeClass : idleClass}`}
      >
        <span className="relative">
          <LayoutDashboard className="h-5 w-5" />
          {/* メッセージはマイページの中へ。未読数はここに表示する */}
          {unreadCount > 0 && (
            <span className="absolute -right-1.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </span>
        <span className="text-[10px] font-bold">マイページ</span>
      </Link>
    </nav>
  );
}
