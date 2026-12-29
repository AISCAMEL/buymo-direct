'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

type Item = { href: string; label: string };
type Group = { title: string; items: Item[] };

const GROUPS: Group[] = [
  // 毎日見るものを上に。めったに使わない画面は下の「その他」にしまう（消してはいない）。
  { title: '毎日見る', items: [
    { href: '/admin', label: 'ダッシュボード（やること）' },
    { href: '/admin/inquiries', label: '申込の一元管理' },
    { href: '/admin/omakase', label: 'おまかせ出品' },
    { href: '/admin/ops', label: '運営（申込・台帳・契約・口コミ）' },
    { href: '/admin/deals', label: '契約・引渡し・支払い' },
    { href: '/admin/step-mail', label: 'ステップメール' },
    { href: '/admin/newsletter', label: 'メールマガジン' },
    { href: '/admin/contracts', label: '電子契約' },
    { href: '/admin/seller-journeys', label: '査定提示〜出品' },
    { href: '/admin/dealer-support', label: '加盟店サポート' },
    { href: '/admin/listing-checks', label: 'AI出品監視' },
    { href: '/admin/appraisals', label: '査定依頼' },
    { href: '/admin/contact', label: 'お問い合わせ' },
    { href: '/admin/referrals', label: '紹介の成約・特典' },
  ] },
  { title: '個人売買', items: [
    { href: '/admin/listings', label: '出品の一覧' },
    { href: '/admin/escrow', label: '取引（エスクロー）' },
    { href: '/admin/kyc', label: '本人確認審査' },
    { href: '/admin/messages', label: 'やりとりの監視' },
    { href: '/admin/risk', label: '危ないやりとりの検知' },
    { href: '/admin/reports', label: '通報' },
  ] },
  { title: '加盟店', items: [
    { href: '/admin/leads', label: '掲載店・加盟店の申込' },
    { href: '/admin/franchise', label: '加盟申込（加盟金）' },
    { href: '/admin/dealers', label: '加盟店管理' },
    { href: '/admin/academy', label: 'アカデミー管理' },
  ] },
  { title: 'お金・集客', items: [
    { href: '/admin/invoices', label: '請求・入金管理' },
    { href: '/admin/settings', label: '料金設定' },
    { href: '/admin/valuation-ai', label: '概算査定の相場補正' },
    { href: '/admin/migrations', label: 'データベースの更新' },
    { href: '/admin/columns', label: 'コラム自動生成' },
    { href: '/admin/marketing', label: '買取集客（承認キュー）' },
  ] },
];

// ふだんは閉じておく画面（開いている画面がこの中ならメニューも開く）
const MORE: Item[] = [
  { href: '/admin/kpi', label: 'KPI' },
  { href: '/admin/loans', label: 'ローン審査' },
  { href: '/admin/buyback', label: '買取保証審査' },
  { href: '/admin/hearing', label: 'ヒアリング（出張・来店）' },
  { href: '/admin/inspections', label: '査定表（現車検査）' },
  { href: '/admin/valuations', label: '査定履歴' },
  { href: '/admin/warranty', label: '保証見積り' },
  { href: '/admin/transport', label: '陸送申込' },
  { href: '/admin/haisha', label: '廃車買取' },
  { href: '/admin/learn', label: '学習コンテンツ' },
  { href: '/admin/onboarding', label: '研修の動画' },
  { href: '/admin/billing', label: '手数料（個別）' },
  { href: '/admin/statements', label: '手数料 締め請求' },
  { href: '/admin/community', label: 'コミュニティ監視' },
  { href: '/admin/announcements', label: 'お知らせ' },
  { href: '/admin/audit', label: '監査ログ' },
  { href: '/admin/cleanup', label: 'テスト・デモの掃除' },
];

const ALL_ITEMS: Item[] = [...GROUPS.flatMap((g) => g.items), ...MORE];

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
          <details open={MORE.some((n) => isActive(pathname, n.href))} className="group">
            <summary className="cursor-pointer list-none rounded-lg px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-slate-400 hover:bg-slate-50">
              その他（{MORE.length}）<span className="ml-1 group-open:hidden">▸</span><span className="ml-1 hidden group-open:inline">▾</span>
            </summary>
            <div className="mt-1 space-y-0.5">
              {MORE.map((n) => {
                const active = isActive(pathname, n.href);
                return (
                  <Link
                    key={n.href}
                    href={n.href}
                    className={`flex items-center rounded-lg px-3 py-1.5 text-sm font-bold transition ${
                      active ? 'bg-navy-500 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    {n.label}
                  </Link>
                );
              })}
            </div>
          </details>
        </div>
      </nav>
    </>
  );
}
