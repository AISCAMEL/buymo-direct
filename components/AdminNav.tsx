'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

type Item = { href: string; label: string };
type Group = { title: string; items: Item[] };

const GROUPS: Group[] = [
  // シンプル化：4本柱の運営に使うものだけ。止めた機能（パーツ・スキル・有料会員・使っていないAI画面・制作用）は
  // メニューから外すだけで、URLとデータは残す。
  { title: 'ホーム', items: [
    { href: '/admin', label: 'ダッシュボード' },
    { href: '/admin/kpi', label: 'KPI' },
  ] },
  { title: '個人売買', items: [
    { href: '/admin/listing-checks', label: 'AI出品監視' },
    { href: '/admin/listings', label: '出品の一覧' },
    { href: '/admin/escrow', label: '取引（エスクロー）' },
    { href: '/admin/kyc', label: '本人確認審査' },
  ] },
  { title: '買取査定', items: [
    { href: '/admin/appraisals', label: '査定依頼' },
    { href: '/admin/hearing', label: 'ヒアリング（出張・来店）' },
    { href: '/admin/inspections', label: '査定表（現車検査）' },
    { href: '/admin/valuations', label: '査定履歴' },
    { href: '/admin/buyback', label: '買取保証審査' },
  ] },
  { title: '付帯サービス', items: [
    { href: '/admin/loans', label: 'ローン審査' },
    { href: '/admin/warranty', label: '保証見積り' },
    { href: '/admin/transport', label: '陸送申込' },
    { href: '/admin/haisha', label: '廃車買取' },
  ] },
  { title: '加盟店', items: [
    { href: '/admin/franchise', label: '加盟申込' },
    { href: '/admin/dealers', label: '加盟店管理' },
    { href: '/admin/dealer-support', label: '加盟店サポート' },
    { href: '/admin/academy', label: 'アカデミー管理' },
    { href: '/admin/learn', label: '学習コンテンツ' },
    { href: '/admin/onboarding', label: '研修の動画' },
  ] },
  { title: 'お金', items: [
    { href: '/admin/invoices', label: '請求・入金管理' },
    { href: '/admin/billing', label: '手数料（個別）' },
    { href: '/admin/statements', label: '手数料 締め請求' },
    { href: '/admin/settings', label: '料金設定' },
  ] },
  { title: 'サポート・設定', items: [
    { href: '/admin/contact', label: 'お問い合わせ' },
    { href: '/admin/messages', label: 'チャット監視' },
    { href: '/admin/community', label: 'コミュニティ監視' },
    { href: '/admin/reports', label: '通報' },
    { href: '/admin/announcements', label: 'お知らせ' },
    { href: '/admin/audit', label: '監査ログ' },
  ] },
  { title: '紹介', items: [
    { href: '/admin/referrals', label: '紹介の成約・特典' },
  ] },
  { title: '集客（SEO・AI検索）', items: [
    { href: '/admin/columns', label: 'コラム自動生成' },
  ] },
];

const ALL_ITEMS: Item[] = GROUPS.flatMap((g) => g.items);

function isActive(pathname: string, href: string): boolean {
  if (href === '/admin') return pathname === '/admin';
  return pathname === href || pathname.startsWith(href + '/');
}

export function AdminNav() {
  const pathname = usePathname();

  return (
    <>
      {/* モバイル：横スクロールの1行 */}
      <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden">
        {ALL_ITEMS.map((n) => {
          const active = isActive(pathname, n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              className={`whitespace-nowrap rounded-lg border px-3 py-2 text-sm font-bold transition ${
                active
                  ? 'border-navy-500 bg-navy-500 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {n.label}
            </Link>
          );
        })}
      </nav>

      {/* デスクトップ：グループ分けの縦サイドバー */}
      <nav className="hidden lg:block">
        <div className="sticky top-20 space-y-5">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wide text-slate-400">{g.title}</p>
              <div className="space-y-0.5">
                {g.items.map((n) => {
                  const active = isActive(pathname, n.href);
                  return (
                    <Link
                      key={n.href}
                      href={n.href}
                      className={`flex items-center rounded-lg px-3 py-2 text-sm font-bold transition ${
                        active
                          ? 'bg-navy-500 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {n.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </nav>
    </>
  );
}
