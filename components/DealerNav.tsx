'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, ClipboardCheck, Wallet, Settings, ChevronDown, Car, GraduationCap, MessagesSquare } from 'lucide-react';

type Item = { href: string; label: string };
type Group = { key: string; label: string; icon: typeof Home; items: Item[] };

// シンプル化：未経験の加盟店が迷わない7項目。パーツ・スキル・有料コンテンツ系は外す。
const GROUPS: Group[] = [
  { key: 'home', label: 'ホーム', icon: Home, items: [
    { href: '/dealer/dashboard', label: '今日やること' },
    { href: '/dealer/guide', label: '使い方ガイド' },
  ] },
  { key: 'cases', label: '案件', icon: ClipboardCheck, items: [
    { href: '/dealer/cases', label: '案件（出張査定・オンライン査定）' },
    { href: '/dealer/hearing', label: 'ヒアリング' },
    { href: '/dealer/inspections', label: '査定表' },
    { href: '/dealer/support', label: '本部サポート（査定ジャッジ・立て替え）' },
  ] },
  { key: 'stock', label: '在庫・売り先', icon: Car, items: [
    { href: '/dealer/listings', label: '在庫（BUYMOダイレクト）' },
    { href: '/dealer/auctions', label: 'オークション出品' },
  ] },
  { key: 'money', label: 'お金', icon: Wallet, items: [
    { href: '/dealer/quotes', label: '見積書' },
    { href: '/dealer/invoices', label: '請求書' },
    { href: '/dealer/billing', label: '手数料・明細' },
  ] },
  { key: 'learn', label: 'アカデミー', icon: GraduationCap, items: [
    { href: '/dealer/academy', label: 'アカデミー（48レッスン）' },
    { href: '/dealer/onboarding', label: 'はじめに・研修（動画）' },
  ] },
  { key: 'community', label: '相談コミュニティ', icon: MessagesSquare, items: [
    { href: '/community', label: 'コミュニティ' },
  ] },
  { key: 'settings', label: '店舗設定・看板QR', icon: Settings, items: [
    { href: '/dealer/settings', label: '店舗設定' },
    { href: '/dealer/qr', label: '看板・店舗QR' },
    { href: '/dealer/staff', label: 'スタッフ' },
  ] },
];

function groupOf(path: string): string {
  for (const g of GROUPS) {
    if (g.items.some((i) => path === i.href || path.startsWith(i.href + '/'))) return g.key;
  }
  return 'home';
}

export function DealerNav() {
  const pathname = usePathname() || '/dealer/dashboard';
  const current = groupOf(pathname);
  const [open, setOpen] = useState<string>(current);
  const active = GROUPS.find((g) => g.key === open) ?? GROUPS[0];

  return (
    <nav className="space-y-2">
      {/* 大項目（7つ）。中身が1つだけの項目はそのままリンクにする */}
      <div className="flex flex-wrap gap-2">
        {GROUPS.map((g) => {
          const Icon = g.icon;
          const isCurrent = g.key === current;
          const isOpen = g.key === open;
          if (g.items.length === 1) {
            const only = g.items[0];
            return (
              <Link
                key={g.key}
                href={only.href}
                onClick={() => setOpen(g.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-bold transition ${
                  isCurrent ? 'border-accent-500 bg-accent-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                {g.label}
              </Link>
            );
          }
          return (
            <button
              key={g.key}
              type="button"
              onClick={() => setOpen(g.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-bold transition ${
                isOpen
                  ? 'border-accent-500 bg-accent-600 text-white'
                  : isCurrent
                    ? 'border-accent-300 bg-accent-50 text-accent-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {g.label}
              <ChevronDown className={`h-3.5 w-3.5 transition ${isOpen ? 'rotate-180' : ''}`} />
            </button>
          );
        })}
      </div>

      {/* 選択中グループの詳細メニュー（中身が2つ以上のときだけ） */}
      {active.items.length > 1 && (
      <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-50 p-2">
        {active.items.map((i) => {
          const isActive = pathname === i.href || pathname.startsWith(i.href + '/');
          return (
            <Link
              key={i.href}
              href={i.href}
              className={`rounded-lg px-3 py-1.5 text-sm font-bold transition ${
                isActive ? 'bg-accent-600 text-white' : 'bg-white text-slate-600 hover:bg-accent-50 hover:text-accent-700'
              }`}
            >
              {i.label}
            </Link>
          );
        })}
      </div>
      )}
    </nav>
  );
}
