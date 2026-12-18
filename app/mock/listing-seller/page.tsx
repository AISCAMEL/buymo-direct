import { MockNotice } from '@/components/MockNotice';
import { ShopClassBadge } from '@/components/ShopClassBadge';
import { SELLER_CLASS_NOTE, SELLER_CLASS_LABEL } from '@/lib/shop-class';
import { formatYen } from '@/lib/format';
import { SAMPLE_SELLERS } from '../samples';

// ④ 車両詳細（/listings/[id]）の販売者区分表示のモック。価格まわりと販売者情報の部分だけを、4区分ぶん並べる。
export const metadata = { title: '車両詳細の販売者区分（モック）｜BUYMO', robots: { index: false, follow: false } };

export default function MockListingSellerPage() {
  return (
    <div className="space-y-6">
      <MockNotice>車両・販売者はサンプルです。車両詳細ページのうち、価格の上の区分表示と、販売者の情報欄だけを並べています。</MockNotice>
      <h1 className="text-2xl font-black text-navy-800">車両詳細の販売者区分</h1>
      <ul className="grid gap-4 md:grid-cols-2">
        {SAMPLE_SELLERS.map((s) => (
          <li key={s.cls} className="card p-5" data-mock-seller={s.cls}>
            <div className="flex flex-wrap items-center gap-2">
              <ShopClassBadge cls={s.cls} suffix="の出品" size="sm" />
              <p className="text-xs font-bold text-accent-600">サンプル</p>
            </div>
            <h2 className="mt-1 text-lg font-black leading-snug">{s.title}</h2>
            <p className="mt-0.5 text-xs text-slate-500">{SELLER_CLASS_NOTE[s.cls]}</p>
            <p className="mt-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">車両価格（税込）</p>
            <p className="text-3xl font-black leading-tight text-navy-700">{formatYen(s.price)}</p>

            {s.cls === 'user' ? (
              <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-700">
                個人オーナーによる出品（個人間売買）です。消費税・インボイスの対象外です。
              </p>
            ) : (
              <div className="mt-4 rounded-xl border border-navy-100 bg-navy-50/40 p-3 text-xs">
                <p className="mb-1.5 flex flex-wrap items-center gap-1.5 font-bold text-navy-700">
                  <ShopClassBadge cls={s.cls} size="sm" />から購入（B2C）
                </p>
                <dl className="space-y-0.5 text-slate-600">
                  <div className="flex justify-between gap-2"><dt className="text-slate-400">販売者</dt><dd className="text-right font-bold">{s.sellerName}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-slate-400">お店の種類</dt><dd className="text-right">{SELLER_CLASS_LABEL[s.cls]}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-slate-400">事業者区分</dt><dd className="text-right">{s.businessType}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-slate-400">インボイス</dt><dd className="text-right">{s.invoice}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-slate-400">古物商許可</dt><dd className="text-right">{s.license}</dd></div>
                </dl>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
