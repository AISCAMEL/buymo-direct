import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { MediaFrame, M, RankCard, ReviewNote } from '@/components/MediaMock';
import { MEDIA, PREFS, SITE_ROLES, CRITERIA, rankShops } from '@/lib/media-mock';
import { PUBLISHED_GENRES } from '@/lib/kaitori-genres';

export const dynamic = 'force-static';
export const metadata = { title: `${MEDIA.name}（仮名）トップ｜比較メディアのモック`, robots: { index: false, follow: false } };

const TONE: Record<string, string> = { media: 'border-slate-800 bg-white', kaitori: 'border-coral-500 bg-coral-50', main: 'border-navy-500 bg-navy-50' };

export default function MediaTopMock() {
  const top = rankShops().slice(0, 3);
  return (
    <MediaFrame current={M}>
      {/* 3サイトの役割 */}
      <section aria-labelledby="roles" className="flex flex-col gap-3" data-site-roles>
        <h2 id="roles" className="text-sm font-black tracking-wider text-slate-500">モック用｜3つのサイトの役割分担</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {SITE_ROLES.map((r) => (
            <div key={r.host} className={`flex flex-col gap-2 rounded-2xl border-2 p-4 ${TONE[r.tone]}`}>
              <p className="break-all font-mono text-xs font-bold text-slate-600">{r.host}</p>
              <p className="font-black text-slate-900">{r.name}</p>
              <ul className="list-disc pl-5 text-sm text-slate-700">{r.items.map((i) => <li key={i}>{i}</li>)}</ul>
              <p className="text-xs text-slate-600">{r.note}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-600">流れ：比較メディアで比べる → BUYMO を選んだ方は kaitori.buymo.me の無料査定・チャット・LINE へ。自分で売りたい方は buymo.me（Direct）へ。</p>
      </section>

      {/* ヒーロー */}
      <section className="flex flex-col gap-4 rounded-2xl bg-slate-900 p-6 text-white sm:p-10">
        <p className="text-xs font-bold tracking-widest text-amber-300">全国の車買取を、公開基準で比べる</p>
        <h1 className="text-2xl font-black leading-tight sm:text-4xl">{MEDIA.tagline}</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-white/85">査定の始めやすさ・相談のしやすさ・費用やキャンセルの書き方など、公式サイトで確かめられる事実だけを点数にしています。口コミや「満足度」は使っていません。</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link href={`${M}/ranking`} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-5 py-3 font-black text-slate-900">全国ランキングを見る<ArrowRight className="h-4 w-4" aria-hidden /></Link>
          <Link href={`${M}/criteria`} className="inline-flex items-center justify-center rounded-xl border border-white/60 px-5 py-3 font-black text-white">ランキングの基準</Link>
        </div>
      </section>

      {/* 地域・ジャンルから */}
      <section aria-labelledby="find" className="flex flex-col gap-3">
        <h2 id="find" className="text-xl font-black text-slate-900">地域・ジャンルから探す</h2>
        <div className="flex flex-wrap gap-2">
          {Object.entries(PREFS).map(([k, v]) => <Link key={k} href={`${M}/area/${k}`} className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold">{v}</Link>)}
          <span className="rounded-full border border-dashed border-slate-300 px-3 py-1.5 text-sm text-slate-500">ほかの都道府県（お店が増えたら追加）</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {PUBLISHED_GENRES.map((g) => <Link key={g.slug} href={`${M}/ranking?genre=${g.slug}`} className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold">{g.label}</Link>)}
        </div>
      </section>

      {/* ランキングの見本 */}
      <section aria-labelledby="top3" className="flex flex-col gap-3">
        <h2 id="top3" className="text-xl font-black text-slate-900">全国ランキング（上位・サンプル）</h2>
        <ReviewNote>順位はサンプルのデータで計算した見本です。基準・配点が確定し、各社の確認が済むまで公開しません。</ReviewNote>
        <div className="flex flex-col gap-3">{top.map((r) => <RankCard key={r.shop.id} r={r} medium="top" compact />)}</div>
        <Link href={`${M}/ranking`} className="inline-flex w-fit items-center gap-1 font-bold text-slate-800 underline underline-offset-4">すべて見る<ArrowRight className="h-4 w-4" aria-hidden /></Link>
      </section>

      {/* 基準の要約 */}
      <section aria-labelledby="crit" className="flex flex-col gap-3">
        <h2 id="crit" className="text-xl font-black text-slate-900">何で比べているか</h2>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {CRITERIA.map((c) => <li key={c.key} className="rounded-xl border border-slate-200 bg-white p-3 text-sm"><b className="text-slate-900">{c.label}</b>（{c.points}点{c.required ? '・必須' : ''}）<span className="mt-1 block text-xs text-slate-600">{c.how}</span></li>)}
        </ul>
      </section>
    </MediaFrame>
  );
}
