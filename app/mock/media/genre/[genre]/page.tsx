import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MediaFrame, M, RankCard, ReviewNote } from '@/components/MediaMock';
import { MEDIA, MEDIA_GENRES, rankShops } from '@/lib/media-mock';

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(MEDIA_GENRES).map((genre) => ({ genre }));
export async function generateMetadata({ params }: { params: Promise<{ genre: string }> }) {
  const g = MEDIA_GENRES[(await params).genre];
  return { title: `${g?.label ?? ''}の車買取ランキング｜${MEDIA.name}（仮名）モック`, robots: { index: false, follow: false } };
}

export default async function MediaGenreMock({ params }: { params: Promise<{ genre: string }> }) {
  const { genre } = await params;
  const g = MEDIA_GENRES[genre];
  if (!g) notFound();
  const list = rankShops({ genre });
  return (
    <MediaFrame current={`${M}/genre/kei`}>
      <section className="flex flex-col gap-3">
        <nav aria-label="パンくず" className="text-xs text-slate-500"><Link href={M} className="underline">トップ</Link> › ジャンル別 › {g.label}</nav>
        <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">{g.label}の車買取ランキング</h1>
        <p className="text-sm text-slate-700">{g.lead}対応ジャンルは各お店の公式サイトの記載で判断しています。</p>
        <nav aria-label="ジャンル" className="flex flex-wrap gap-2">
          {Object.entries(MEDIA_GENRES).map(([k, v]) => <Link key={k} href={`${M}/genre/${k}`} aria-current={k === genre ? 'page' : undefined} className={`rounded-full border px-3 py-1.5 text-sm font-bold ${k === genre ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white'}`}>{v.label}</Link>)}
        </nav>
        <p className="text-xs text-slate-600" data-genre-count>{g.label}に対応：{list.length} 件（サンプルを含む）</p>
      </section>
      <section className="flex flex-col gap-3" aria-label="ランキング">{list.map((r) => <RankCard key={r.shop.id} r={r} medium={`genre-${genre}`} />)}</section>
      <section className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700" data-genre-points>
        <h2 className="font-black text-slate-900">{g.label}を売る前に整理しておくこと</h2>
        <ul className="list-disc pl-5">{g.points.map((p) => <li key={p} className="mt-1">{p}</li>)}</ul>
        <p className="text-xs text-slate-500">詳しい説明は BUYMO 車買取のジャンルページ（kaitori.buymo.me）に置く想定です。</p>
      </section>
      <ReviewNote>ジャンルページの公開範囲（軽自動車・ミニバン・事故車から始めるか、kaitori のジャンルと同じ7つにそろえるか）</ReviewNote>
    </MediaFrame>
  );
}
