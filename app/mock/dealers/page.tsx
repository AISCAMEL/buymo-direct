import Link from 'next/link';
import { Car, Home, MapPin, MessageCircle, Store } from 'lucide-react';
import { MockNotice } from '@/components/MockNotice';
import { ShopClassBadge } from '@/components/ShopClassBadge';
import { SELLER_CLASS_LABEL, SHOP_CLASS_ABOUT, SHOP_CLASS_ORDER, isShopClass, type ShopClass } from '@/lib/shop-class';
import { SAMPLE_SHOPS } from '../samples';

// ③ 店舗紹介（/dealers）の区分・バッジ表示のモック。サンプル店舗だけを表示する。
export const metadata = { title: '店舗紹介（区分表示のモック）｜BUYMO', robots: { index: false, follow: false } };

export default async function MockDealersPage({ searchParams }: { searchParams: Promise<{ cls?: string }> }) {
  const { cls } = await searchParams;
  const sel: ShopClass | null = isShopClass(cls) ? cls : null;
  const shops = SAMPLE_SHOPS
    .filter((s) => (sel ? s.cls === sel : true))
    .sort((a, b) => SHOP_CLASS_ORDER.indexOf(a.cls) - SHOP_CLASS_ORDER.indexOf(b.cls));

  return (
    <div className="space-y-8">
      <MockNotice>店舗はすべてサンプルです。並び順（直営 → 加盟店 → 掲載店）は仮置きで、優先表示の強さは未決定です。</MockNotice>

      <section className="rounded-3xl bg-navy-700 px-6 py-10 text-white sm:px-10">
        <p className="text-sm font-bold text-accent-300">全国のBUYMO加盟店・掲載店</p>
        <h1 className="mt-2 text-3xl font-black leading-tight sm:text-4xl">お近くのお店に、<br className="sm:hidden" />直接相談できます。</h1>
        <p className="mt-3 max-w-xl text-sm text-navy-100 sm:text-base">
          BUYMOの店舗には、BUYMO直営・BUYMO加盟店・BUYMO掲載店の3つの種類があります。お店の種類はバッジで確認できます。
        </p>
      </section>

      <nav aria-label="お店の種類で絞り込む" className="flex flex-wrap gap-2">
        <Chip href="/mock/dealers" on={!sel}>すべて</Chip>
        {SHOP_CLASS_ORDER.map((c) => (
          <Chip key={c} href={`/mock/dealers?cls=${c}`} on={sel === c}>{SELLER_CLASS_LABEL[c]}</Chip>
        ))}
      </nav>

      <ul className="grid gap-4 sm:grid-cols-2">
        {shops.map((s) => (
          <li key={s.key} className="card flex flex-col gap-3 p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-navy-100">
                <Store className="h-7 w-7 text-navy-400" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <ShopClassBadge cls={s.cls} size="sm" />
                <p className="mt-1 text-lg font-black text-navy-800">{s.name}</p>
                <p className="flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3.5 w-3.5" aria-hidden />{s.prefecture}・{s.area}</p>
              </div>
            </div>
            <p className="text-sm font-bold text-accent-600">{s.tagline}</p>
            <p className="inline-flex w-fit items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
              {s.mobile ? <Car className="h-3.5 w-3.5" aria-hidden /> : <Home className="h-3.5 w-3.5" aria-hidden />}{s.mobile ? '出張対応' : '店舗'}
            </p>
            <div className="mt-auto flex flex-wrap gap-2">
              <Link href={`/mock/dealers/${s.key}`} className="btn-outline px-4 py-2 text-sm">お店のページを見る</Link>
              <span className="btn cursor-not-allowed bg-slate-200 px-4 py-2 text-sm text-slate-500"><MessageCircle className="h-4 w-4" aria-hidden />相談する（モック）</span>
            </div>
          </li>
        ))}
      </ul>

      <section className="grid gap-3 rounded-2xl bg-slate-50 p-5 text-sm text-slate-600 sm:grid-cols-3">
        {SHOP_CLASS_ORDER.map((c) => (
          <div key={c} className="flex flex-col gap-1.5">
            <ShopClassBadge cls={c} size="sm" />
            <p>{SHOP_CLASS_ABOUT[c]}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-1 text-sm text-slate-600 sm:flex-row sm:gap-6">
        <p>販売店・買取店の方へ：<Link href="/for-shops" className="font-bold text-navy-600 underline">BUYMO Direct 掲載店募集</Link></p>
        <p>買取を始めたい方へ：<Link href="/fc" className="font-bold text-navy-600 underline">BUYMO加盟店募集</Link></p>
      </section>
    </div>
  );
}

function Chip({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} aria-current={on ? 'page' : undefined} className={`rounded-full px-4 py-2 text-sm font-bold ${on ? 'bg-navy-600 text-white' : 'border border-slate-200 bg-white text-navy-700 hover:border-navy-300'}`}>
      {children}
    </Link>
  );
}
