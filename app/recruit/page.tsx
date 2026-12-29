import Link from 'next/link';
import { ArrowRight, Car, Store } from 'lucide-react';
import { AttributionCapture } from '@/components/AttributionCapture';

// 旧・掲載店/加盟店募集の入口。動線を分けたため、ここは分岐だけを行う。
// Direct側の掲載店募集は /for-shops、FC加盟店募集LPは /fc。
export const dynamic = 'force-static';
export const metadata = {
  title: 'BUYMO掲載店・FC加盟店募集｜申込先のご案内',
  description: 'BUYMOの掲載店募集（販売店の在庫掲載）とFC加盟店募集は申込先が分かれています。ご希望に合わせてお選びください。',
  alternates: { canonical: '/recruit' },
};

export default function RecruitPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-8 py-12">
      <AttributionCapture />
      <section className="text-center">
        <p className="text-xs font-black tracking-widest text-gold-600">BUYMO 掲載店・FC加盟店募集</p>
        <h1 className="mt-3 text-3xl font-black leading-tight text-navy-800">申込先が分かれています</h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
          在庫を掲載する「掲載店」と、買取案件の配分・研修が付く「FC加盟店」は、動線が異なります。
          ご希望の方をお選びください。
        </p>
      </section>
      <section className="grid gap-4 sm:grid-cols-2">
        <Link href="/for-shops" className="card flex flex-col gap-3 p-6 hover:shadow-md">
          <Store className="h-8 w-8 text-accent-600" />
          <b className="text-xl font-black text-navy-800">掲載店募集</b>
          <span className="text-sm leading-relaxed text-slate-600">
            販売店の在庫掲載です。無料登録・掲載無料、固定費なし。課金はお客様から問い合わせが来た分だけです。
          </span>
          <span className="mt-auto inline-flex items-center gap-1 font-black text-accent-700">掲載店の申込へ <ArrowRight className="h-4 w-4" /></span>
        </Link>
        <Link href="/fc" className="card flex flex-col gap-3 p-6 hover:shadow-md">
          <Car className="h-8 w-8 text-accent-600" />
          <b className="text-xl font-black text-navy-800">FC加盟店募集</b>
          <span className="text-sm leading-relaxed text-slate-600">
            BUYMOの看板で買取と販売を伸ばす加盟です。買取案件の配分・研修・優先表示・問い合わせ単価の優遇があります。
          </span>
          <span className="mt-auto inline-flex items-center gap-1 font-black text-accent-700">FC加盟の相談へ <ArrowRight className="h-4 w-4" /></span>
        </Link>
      </section>
    </div>
  );
}
