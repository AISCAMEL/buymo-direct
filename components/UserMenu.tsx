'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import {
  ChevronDown, LayoutDashboard, MessageSquare, Store, ShieldAlert, LogOut,
  UserRound, Bell,
} from 'lucide-react';
import { badgeText, countLabel, labelWithCount } from '@/lib/badge';

type Props = {
  unreadCount: number;
  pendingReviews: number;
  pendingEscrows: number;
  isAdmin: boolean;
  isDealer?: boolean;
  /** 業者トラック（プロ・加盟店・有料会員・本部）か。個人には買取系を出さない。 */
  businessTrack?: boolean;
  /** 買取加盟（全開放）：有料会員もそのまま利用可。 */
  buybackOpen?: boolean;
  /** スキル登録のみ：買取を学ぶ・コミュニティは見えるが、有料会員は後出し（ご案内）。 */
  skillTrack?: boolean;
};

function Badge({ n, color, what }: { n: number; color: string; what: string }) {
  const text = badgeText(n);
  if (!text) return null;
  return (
    <span className={`ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold text-white ${color}`}>
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">{what} {countLabel(n)}</span>
    </span>
  );
}

export function UserMenu({ unreadCount, pendingReviews, pendingEscrows, isAdmin, isDealer, businessTrack }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const total = unreadCount + pendingReviews + pendingEscrows;

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const item = 'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100';

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
        aria-label={labelWithCount('アカウントメニュー', '未読・未対応', total)}
        aria-expanded={open}
      >
        <UserRound className="h-4 w-4" />
        <span className="hidden sm:inline">アカウント</span>
        <ChevronDown className={`h-3.5 w-3.5 transition ${open ? 'rotate-180' : ''}`} />
        {badgeText(total) && !open && (
          <span aria-hidden="true" className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {badgeText(total)}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
          {/* 各機能はマイページ左のサイドバーに集約。ここはアカウント操作だけに絞る。 */}
          <Link href="/dashboard" className={item} onClick={() => setOpen(false)}>
            <LayoutDashboard className="h-4 w-4 text-slate-400" /> マイページ
            <Badge n={pendingEscrows} color="bg-amber-500" what="進行中の取引" />
          </Link>
          <Link href="/messages" className={item} onClick={() => setOpen(false)}>
            <MessageSquare className="h-4 w-4 text-slate-400" /> メッセージ
            <Badge n={unreadCount} color="bg-red-500" what="未読メッセージ" />
          </Link>
          <Link href="/dashboard/profile" className={item} onClick={() => setOpen(false)}>
            <UserRound className="h-4 w-4 text-slate-400" /> プロフィール
          </Link>
          <Link href="/dashboard/settings" className={item} onClick={() => setOpen(false)}>
            <Bell className="h-4 w-4 text-slate-400" /> 通知・メール設定
          </Link>

          {/* 有料会員・会員コンテンツはいったん止める。加盟の案内は加盟店募集ページに一本化。 */}
          {/* 本部（管理者）には掲載店募集を出さない */}
          {businessTrack && !isDealer && !isAdmin && (
            <>
              <div className="my-1 border-t border-slate-100" />
              <Link href="/for-shops" className={`${item} text-gold-700`} onClick={() => setOpen(false)}>
                <Store className="h-4 w-4 text-gold-500" /> 掲載店募集
              </Link>
            </>
          )}

          {(isDealer || isAdmin) && <div className="my-1 border-t border-slate-100" />}
          {isDealer && (
            <Link href="/dealer/dashboard" className={`${item} text-navy-700`} onClick={() => setOpen(false)}>
              <Store className="h-4 w-4 text-navy-500" /> 加盟店管理
            </Link>
          )}
          {isAdmin && (
            <Link href="/admin" className={`${item} text-accent-600`} onClick={() => setOpen(false)}>
              <ShieldAlert className="h-4 w-4 text-accent-500" /> 管理（本部）
            </Link>
          )}

          <div className="my-1 border-t border-slate-100" />
          <form action="/auth/signout" method="post">
            <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-bold text-slate-500 hover:bg-slate-100">
              <LogOut className="h-4 w-4 text-slate-400" /> ログアウト
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
