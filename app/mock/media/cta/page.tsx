import { ArrowDown } from 'lucide-react';
import { MediaFrame, M, ReviewNote, ShopCtas } from '@/components/MediaMock';
import { MEDIA, shopById } from '@/lib/media-mock';

export const dynamic = 'force-static';
export const metadata = { title: `査定への導線｜${MEDIA.name}（仮名）モック`, robots: { index: false, follow: false } };

const FLOW = [
  { t: `${MEDIA.name}（media.buymo.me）`, b: 'ランキング・地域別・お店の詳細で比べる' },
  { t: 'お店のボタンを押す', b: 'BUYMO 車買取：無料査定／チャット／LINE。他社：公式サイト（許諾後）' },
  { t: 'kaitori.buymo.me（BUYMO 車買取）', b: '無料査定（7項目・約1分）またはチャットが開いた状態で表示。LINE は公式アカウントへ' },
  { t: '担当者から案内', b: '査定額の確認・相談。売るかどうかは金額を見てから' },
];

export default function MediaCtaMock() {
  const buymo = shopById('buymo')!;
  return (
    <MediaFrame current={`${M}/cta`}>
      <section className="flex flex-col gap-3">
        <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">査定への導線（CTA）</h1>
        <p className="text-sm text-slate-700">比較メディアからの申込は作りません。ボタンは kaitori.buymo.me の無料査定・チャット・LINE へつなぎ、どこから来たか分かるよう URL に印（utm_source=media）を付けます。</p>
      </section>
      <ol className="flex flex-col items-stretch gap-1" data-cta-flow>
        {FLOW.map((f, i) => (
          <li key={f.t} className="flex flex-col items-center gap-1">
            <div className="w-full rounded-2xl border border-slate-200 bg-white p-4"><p className="font-black text-slate-900">{i + 1}. {f.t}</p><p className="mt-1 text-sm text-slate-600">{f.b}</p></div>
            {i < FLOW.length - 1 && <ArrowDown className="h-5 w-5 text-slate-400" aria-hidden />}
          </li>
        ))}
      </ol>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-black text-slate-900">ボタンの見本（BUYMO 車買取）</h2>
        <ShopCtas shop={buymo} medium="cta-sample" />
        <p className="text-xs text-slate-600">ボタンは kaitori.buymo.me を開くだけで、ここから申込・送信はしません。</p>
        <h2 className="text-xl font-black text-slate-900">ボタンの見本（他社・加盟店・掲載店）</h2>
        <ShopCtas shop={shopById('sample-other-a')!} medium="cta-sample" />
        <ReviewNote>加盟店・掲載店の問い合わせを、BUYMO の窓口で受けるか、お店に直接つなぐか</ReviewNote>
      </section>
    </MediaFrame>
  );
}
