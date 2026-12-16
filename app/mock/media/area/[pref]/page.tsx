import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MediaFrame, M, RankCard, ReviewNote } from '@/components/MediaMock';
import { MEDIA, PREFS, rankShops } from '@/lib/media-mock';

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(PREFS).map((pref) => ({ pref }));
export async function generateMetadata({ params }: { params: Promise<{ pref: string }> }) {
  const name = PREFS[(await params).pref] ?? '';
  return { title: `${name}の車買取ランキング｜${MEDIA.name}（仮名）モック`, robots: { index: false, follow: false } };
}

export default async function MediaAreaMock({ params }: { params: Promise<{ pref: string }> }) {
  const { pref } = await params;
  const name = PREFS[pref];
  if (!name) notFound();
  const list = rankShops({ pref });
  const local = list.filter((r) => !r.shop.prefs.includes('all'));
  return (
    <MediaFrame current={`${M}/area/fukushima`}>
      <section className="flex flex-col gap-3">
        <nav aria-label="パンくず" className="text-xs text-slate-500"><Link href={M} className="underline">トップ</Link> › 地域別 › {name}</nav>
        <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">{name}の車買取ランキング</h1>
        <p className="text-sm text-slate-700">{name}に対応している買取店を、全国ランキングと同じ基準で並べています。全国対応のお店と、{name}のお店（加盟店・掲載店など）が対象です。</p>
        <nav aria-label="地域" className="flex flex-wrap gap-2">
          {Object.entries(PREFS).map(([k, v]) => <Link key={k} href={`${M}/area/${k}`} aria-current={k === pref ? 'page' : undefined} className={`rounded-full border px-3 py-1.5 text-sm font-bold ${k === pref ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white'}`}>{v}</Link>)}
        </nav>
        <p className="text-xs text-slate-600" data-local-count>この地域のお店（全国対応を除く）：{local.length} 件（サンプル）</p>
        {local.length === 0 && <ReviewNote>地域のお店が0件のページを公開するか（全国対応だけの一覧になる）。公開しない案もあり</ReviewNote>}
      </section>
      <section className="flex flex-col gap-3" aria-label="ランキング">{list.map((r) => <RankCard key={r.shop.id} r={r} medium={`area-${pref}`} />)}</section>
      <section className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
        <h2 className="font-black text-slate-900">{name}で車を売るときの情報</h2>
        <p>地域の手続きや相場の考え方は、BUYMO 車買取の都道府県ページ（kaitori.buymo.me）で説明する想定です。</p>
      </section>
    </MediaFrame>
  );
}
