'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { Home, Search, PlusCircle, ClipboardCheck, LayoutDashboard, Phone, MessageCircle } from 'lucide-react';
import { PHONE_TEL, PHONE_HOURS, LINE_URL } from '@/lib/contact';
import { contactBarMode, isChatThread } from '@/lib/contact-bar';
import { badgeText, labelWithCount } from '@/lib/badge';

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

  const contactMode = contactBarMode(pathname);
  // チャット画面では出さない（画面下はメッセージの入力欄が使う）
  const hidden = isChatThread(pathname);

  // 下部メニューの高さを CSS 変数 --bottom-nav-h に入れる（画面下の固定ボタンがすぐ上に並べるため）
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = rootRef.current;
    if (!el) { document.documentElement.style.setProperty('--bottom-nav-h', '0px'); return; }
    const set = () => document.documentElement.style.setProperty('--bottom-nav-h', `${el.getBoundingClientRect().height}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, [contactMode, hidden]);

  if (hidden) return null;

  return (
    <div ref={rootRef} data-bottom-nav data-contact-bar={contactMode} className="fixed inset-x-0 bottom-0 z-40 sm:hidden">
    {/* 査定ページ：電話・LINE は小さく（主導線はチャット） */}
    {contactMode === 'compact' && (
      <div className="flex items-center justify-end gap-1.5 border-t border-slate-200 bg-white/95 px-3 py-1 backdrop-blur">
        <span className="mr-auto hidden whitespace-nowrap text-[11px] font-bold text-slate-500 min-[360px]:inline">お電話・LINEでも相談できます</span>
        <a href={PHONE_TEL} data-contact-compact="tel" className="inline-flex h-7 shrink-0 whitespace-nowrap items-center gap-1 rounded-full border border-slate-300 px-2.5 text-[12px] font-bold text-slate-700 active:bg-slate-100" aria-label={`電話で相談する（${PHONE_HOURS}）`}>
          <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
          電話で相談
        </a>
        <a href={LINE_URL} target="_blank" rel="noreferrer" data-contact-compact="line" className="inline-flex h-7 shrink-0 whitespace-nowrap items-center gap-1 rounded-full border border-[#06C755] px-2.5 text-[12px] font-bold text-[#05a647] active:bg-green-50">
          <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
          LINE
        </a>
      </div>
    )}
    {/* 相談バー：電話（24時間受付）と LINE */}
    {contactMode === 'full' && (
      <div className="grid grid-cols-2 gap-2 border-t border-slate-200 bg-white/95 px-3 py-1.5 backdrop-blur">
        <a href={PHONE_TEL} className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-navy-600 text-white active:bg-navy-700" aria-label={`電話で相談する（${PHONE_HOURS}）`}>
          <Phone className="h-4 w-4 shrink-0" />
          <span className="flex flex-col leading-none">
            <span className="text-[13px] font-black">電話で相談</span>
            <span className="mt-0.5 text-[9px] font-bold text-white/80">{PHONE_HOURS}</span>
          </span>
        </a>
        <a href={LINE_URL} target="_blank" rel="noreferrer" className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#06C755] text-white active:opacity-90">
          <MessageCircle className="h-4 w-4 shrink-0" />
          <span className="text-[13px] font-black">LINEで相談</span>
        </a>
      </div>
    )}
    <nav className="flex border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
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
        aria-label={labelWithCount('マイページ', '未読メッセージ', unreadCount)}
        className={`flex flex-1 flex-col items-center gap-0.5 py-2 ${isActive('/dashboard') ? activeClass : idleClass}`}
      >
        <span className="relative">
          <LayoutDashboard className="h-5 w-5" />
          {/* メッセージはマイページの中へ。未読数はここに表示する */}
          {badgeText(unreadCount) && (
            <span aria-hidden="true" className="absolute -right-1.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
              {badgeText(unreadCount)}
            </span>
          )}
        </span>
        <span className="text-[10px] font-bold">マイページ</span>
      </Link>
    </nav>
    </div>
  );
}
