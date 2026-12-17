import Link from 'next/link';
import { Eye } from 'lucide-react';

export const OPS = '/mock/ops';

/** 法務確認前・Preview専用であることを示す帯 */
export function OpsNotice({ children }: { children?: React.ReactNode }) {
  return (
    <div data-mock-notice role="note" className="flex items-start gap-2 rounded-2xl border-2 border-dashed border-coral-500 bg-coral-50 px-4 py-3 text-sm text-slate-700">
      <Eye className="mt-0.5 h-4 w-4 shrink-0 text-coral-500" aria-hidden />
      <p>
        <b className="text-navy-800">法務最終確認前の案・確認用のモックです（公開前）。</b>
        {children ?? '表示している案件・金額・店舗はサンプルです。送信・申込・決済はできません。'}
      </p>
    </div>
  );
}

const NAV = [
  { href: OPS, t: '目次' },
  { href: `${OPS}/flows`, t: 'パターン別フロー' },
  { href: `${OPS}/kaitori`, t: '買取の契約ルール' },
  { href: `${OPS}/roles`, t: '立場ごとの見え方' },
  { href: `${OPS}/partners`, t: '事業者の区分と課金' },
  { href: `${OPS}/ai-calls`, t: 'AI電話' },
  { href: `${OPS}/mypage`, t: 'マイページ（買取）' },
  { href: `${OPS}/shop`, t: '店舗の画面' },
  { href: `${OPS}/accounting`, t: '会計' },
  { href: `${OPS}/live`, t: 'データ連携' },
  { href: `${OPS}/billing`, t: '成果課金台帳' },
  { href: `${OPS}/notify`, t: '通知' },
  { href: `${OPS}/media`, t: 'メディア・口コミ' },
  { href: `${OPS}/sns`, t: 'SNS・記事の準備' },
  { href: '/mock/legal', t: '契約・規約の文書' },
];

export function OpsFrame({ children, current, title, lead }: { children: React.ReactNode; current: string; title: string; lead?: string }) {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <OpsNotice />
      <nav aria-label="モック内" className="flex flex-wrap gap-1.5 text-sm">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} aria-current={current === n.href ? 'page' : undefined}
            className={`rounded-full border px-3 py-1 font-bold ${current === n.href ? 'border-navy-700 bg-navy-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>{n.t}</Link>
        ))}
      </nav>
      <header className="flex flex-col gap-2">
        <h1 className="h-accent text-2xl font-black text-navy-800 sm:text-3xl">{title}</h1>
        {lead && <p className="text-sm leading-relaxed text-slate-600">{lead}</p>}
      </header>
      {children}
    </div>
  );
}

/** 確定／未確定／要法務 の印 */
export function StatusTag({ s }: { s: 'decided' | 'tentative' | 'legal' }) {
  const m = { decided: ['確定', 'bg-leaf-50 text-leaf-700 border-leaf-500'], tentative: ['未確定', 'bg-mustard-50 text-mustard-ink border-mustard-500'], legal: ['要法務', 'bg-coral-50 text-coral-600 border-coral-500'] }[s];
  return <span className={`inline-flex w-fit shrink-0 items-center rounded border px-1.5 py-0.5 text-[11px] font-black ${m[1]}`}>{m[0]}</span>;
}

export const yen = (n: number) => `${Math.round(n).toLocaleString('ja-JP')}円`;
