import { MediaFrame, M, RankCard, ReviewNote } from '@/components/MediaMock';
import { MEDIA, rankShops } from '@/lib/media-mock';
import { PUBLISHED_GENRES } from '@/lib/kaitori-genres';
import Link from 'next/link';

export const metadata = { title: `全国の車買取ランキング｜${MEDIA.name}（仮名）モック`, robots: { index: false, follow: false } };

export default async function MediaRankingMock({ searchParams }: { searchParams: Promise<{ genre?: string }> }) {
  const genre = (await searchParams).genre;
  const g = PUBLISHED_GENRES.find((x) => x.slug === genre);
  const list = rankShops({ genre: g?.slug });
  return (
    <MediaFrame current={`${M}/ranking`}>
      <section className="flex flex-col gap-3">
        <p className="text-xs font-bold text-slate-500">全国{g ? `｜${g.label}` : ''}</p>
        <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">{g ? `${g.label}の買取` : '車買取'}ランキング（全国）</h1>
        <div className="flex flex-col gap-1 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700" data-ranking-note>
          <p><b>順位の決め方：</b>公開している6つの基準の合計点（100点）。同点は同じ順位です。<Link href={`${M}/criteria`} className="font-bold underline">基準と配点</Link></p>
          <p><b>運営との関係：</b>このサイトの運営は BUYMO です。BUYMO 車買取は「自社サービス」としてランキングに含めています。</p>
          <p><b>費用：</b>掲載に費用を受け取るお店には「PR」と表示します。費用の有無で順位は変えません。</p>
          <p><b>データ：</b>点数はサンプル／仮置きです。確認日：未確認（公開前に記入）</p>
        </div>
        <ReviewNote>自社サービスをランキングに含める形でよいか（ランキングの外に分けて出す案もあり）</ReviewNote>
        <nav aria-label="ジャンル" className="flex flex-wrap gap-2">
          <Link href={`${M}/ranking`} className={`rounded-full border px-3 py-1.5 text-sm font-bold ${!g ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white'}`}>すべて</Link>
          {PUBLISHED_GENRES.map((x) => <Link key={x.slug} href={`${M}/ranking?genre=${x.slug}`} className={`rounded-full border px-3 py-1.5 text-sm font-bold ${g?.slug === x.slug ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white'}`}>{x.label}</Link>)}
        </nav>
      </section>
      <section className="flex flex-col gap-3" aria-label="ランキング">
        {list.length ? list.map((r) => <RankCard key={r.shop.id} r={r} medium="ranking" />) : <p className="text-sm text-slate-600">このジャンルに対応するお店はまだありません。</p>}
      </section>
    </MediaFrame>
  );
}
