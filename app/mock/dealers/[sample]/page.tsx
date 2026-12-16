import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Car, Home, MapPin, Store } from 'lucide-react';
import { MockNotice } from '@/components/MockNotice';
import { ShopClassBadge } from '@/components/ShopClassBadge';
import { SELLER_CLASS_LABEL, SHOP_CLASS_ABOUT } from '@/lib/shop-class';
import { SAMPLE_SHOPS, sampleShop } from '../../samples';

// ③ 店舗ページ（/dealers/[id]）の区分・バッジ表示のモック。サンプル店舗だけ。
export const metadata = { title: '店舗ページ（区分表示のモック）｜BUYMO', robots: { index: false, follow: false } };
export function generateStaticParams() { return SAMPLE_SHOPS.map((s) => ({ sample: s.key })); }

export default async function MockDealerPage({ params }: { params: Promise<{ sample: string }> }) {
  const { sample } = await params;
  const s = sampleShop(sample);
  if (!s) notFound();
  return (
    <div className="space-y-6">
      <MockNotice>店舗・在庫はサンプルです。</MockNotice>

      <div className="card p-6">
        <p className="mb-3 text-sm font-bold text-accent-600">{s.tagline}</p>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-navy-100">
            <Store className="h-10 w-10 text-navy-400" aria-hidden />
          </div>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black text-navy-800">{s.name}</h1>
              <ShopClassBadge cls={s.cls} />
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-black ${s.mobile ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                {s.mobile ? <Car className="h-3.5 w-3.5" aria-hidden /> : <Home className="h-3.5 w-3.5" aria-hidden />}{s.mobile ? '出張対応' : '店舗'}
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-600">{s.description}</p>
            <p className="mt-3 flex items-center gap-1 text-sm text-slate-500"><MapPin className="h-4 w-4" aria-hidden />{s.prefecture}・{s.area}</p>
          </div>
          <div className="flex shrink-0 gap-4 text-center">
            <div><p className="text-2xl font-black text-navy-700">—</p><p className="text-xs text-slate-400">公開中</p></div>
            <div><p className="text-2xl font-black text-navy-700">—</p><p className="text-xs text-slate-400">成約</p></div>
          </div>
        </div>
      </div>

      <section className="rounded-2xl bg-slate-50 p-5 text-sm text-slate-600">
        <p className="font-bold text-navy-800">{SELLER_CLASS_LABEL[s.cls]}とは</p>
        <p className="mt-1">{SHOP_CLASS_ABOUT[s.cls]}</p>
      </section>

      <nav className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm" aria-label="ほかのサンプル">
        {SAMPLE_SHOPS.filter((x) => x.key !== s.key).map((x) => (
          <Link key={x.key} href={`/mock/dealers/${x.key}`} className="text-navy-600 hover:underline">{x.name}</Link>
        ))}
      </nav>
      <div className="text-center">
        <Link href="/mock/dealers" className="text-sm text-navy-600 hover:underline">← 店舗一覧（モック）に戻る</Link>
      </div>
    </div>
  );
}
