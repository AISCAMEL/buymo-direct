import Link from 'next/link';
import type { Metadata } from 'next';
import { Search, ShoppingCart, ClipboardCheck, Gift, Store, ArrowRight } from 'lucide-react';
import { FaqChatButton } from '@/components/FaqChatButton';

export const metadata: Metadata = { title: 'ページが見つかりません', robots: { index: false } };

// 404：迷った人を、4本柱（個人売買・買取査定・紹介・加盟店募集）と検索・AIチャットに戻す。
const PILLARS = [
  { href: '/listings', icon: ShoppingCart, title: '個人売買', sub: '車を探す・出品する' },
  { href: '/listings/valuation', icon: ClipboardCheck, title: '買取査定', sub: '約1分で買取額の目安' },
  { href: '/referral', icon: Gift, title: '紹介する', sub: '成約で5,000円分のギフト' },
  { href: '/fc', icon: Store, title: 'FC加盟店募集', sub: '未経験の方も事業者の方も' },
];

export default function NotFound() {
  return (
    <div className="mx-auto max-w-3xl py-8 sm:py-14">
      <div className="grid items-center gap-6 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-10">
        {/* 道路標識のような「404」：行き止まりを表す */}
        <div className="mx-auto flex h-36 w-36 -rotate-3 flex-col items-center justify-center rounded-3xl border-[6px] border-white bg-navy-700 text-white shadow-lg ring-4 ring-navy-700 sm:h-44 sm:w-44">
          <span className="text-5xl font-black tracking-tight sm:text-6xl">404</span>
          <span className="mt-1 text-xs font-bold text-gold-400">この先 行き止まり</span>
        </div>
        <div className="text-center sm:text-left">
          <h1 className="text-2xl font-black leading-tight text-navy-800 sm:text-3xl">ページが見つかりません</h1>
          <p className="mt-2 text-slate-600">
            お探しのページは、移動したか削除された可能性があります。URLに間違いがないかご確認のうえ、下の入口からお進みください。
          </p>
          <form action="/listings" className="mt-4 flex gap-2">
            <label htmlFor="nf-q" className="sr-only">車を探す</label>
            <input id="nf-q" name="q" className="input flex-1" placeholder="車名・メーカーで探す（例：プリウス）" />
            <button className="btn-primary shrink-0"><Search className="h-4 w-4" />探す</button>
          </form>
        </div>
      </div>

      <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {PILLARS.map((p) => (
          <Link key={p.href} href={p.href} className="card group flex flex-col gap-2 p-4 transition hover:-translate-y-0.5 hover:shadow-md">
            <p.icon className="h-6 w-6 text-accent-600" />
            <span className="font-black text-navy-800">{p.title}</span>
            <span className="text-xs text-slate-500">{p.sub}</span>
            <span className="mt-auto flex items-center gap-1 text-xs font-bold text-accent-600">開く<ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" /></span>
          </Link>
        ))}
      </div>

      <div className="mt-8 flex flex-col items-center gap-3 rounded-2xl bg-slate-50 p-5 text-center sm:flex-row sm:justify-between sm:text-left">
        <p className="text-sm text-slate-600">
          探しているものが見つからないときは、AIチャットに聞くか、
          <Link href="/contact" className="font-bold text-navy-600 underline">お問い合わせ</Link>
          ください。
        </p>
        <div className="flex shrink-0 gap-2">
          <FaqChatButton />
          <Link href="/" className="btn-outline">トップへ</Link>
        </div>
      </div>
    </div>
  );
}
