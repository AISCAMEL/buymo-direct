import Link from 'next/link';
import { AlertTriangle, ArrowRight, Check, Minus, HelpCircle } from 'lucide-react';
import { MockNotice } from '@/components/MockNotice';
import { MEDIA, mediaName, RELATION_LABEL, scoreBreakdown, type Fact, type MediaShop, type Ranked } from '@/lib/media-mock';

// 比較メディア（media.buymo.me 予定）のモック用の部品。本番には使わない。
export const M = '/mock/media';
const withUtm = (url: string, medium: string) => {
  const [base, hash] = url.split('#');
  return `${base}${base.includes('?') ? '&' : '?'}utm_source=media&utm_medium=${medium}${hash ? `#${hash}` : ''}`;
};

export function ReviewNote({ children }: { children: React.ReactNode }) {
  return (
    <p data-review className="flex w-fit gap-1.5 rounded-lg border border-dashed border-coral-500 bg-white px-3 py-1.5 text-xs font-bold text-coral-600">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>要確認：{children}</span>
    </p>
  );
}

export function RelationBadge({ shop }: { shop: MediaShop }) {
  const r = RELATION_LABEL[shop.relation];
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {r && <span data-pr={shop.relation} title={r.note} className="rounded border border-slate-400 bg-white px-1.5 py-0.5 text-[11px] font-black text-slate-700">{r.label}</span>}
      {shop.sample && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-500">サンプル</span>}
    </span>
  );
}

const FACT_ICON: Record<Fact, { i: typeof Check; t: string; c: string }> = {
  yes: { i: Check, t: 'あり', c: 'text-emerald-700' },
  no: { i: Minus, t: 'なし', c: 'text-slate-500' },
  unknown: { i: HelpCircle, t: '未確認', c: 'text-amber-700' },
};
export function FactMark({ f }: { f: Fact }) {
  const x = FACT_ICON[f];
  return <span className={`inline-flex items-center gap-1 text-sm font-bold ${x.c}`}><x.i className="h-4 w-4" aria-hidden />{x.t}</span>;
}

export function MediaFrame({ children, current }: { children: React.ReactNode; current?: string }) {
  const nav = [
    { href: M, t: 'トップ' },
    { href: `${M}/ranking`, t: '全国ランキング' },
    { href: `${M}/area/fukushima`, t: '地域別' },
    { href: `${M}/genre/kei`, t: 'ジャンル別' },
    { href: `${M}/criteria`, t: 'ランキング基準' },
    { href: `${M}/cta`, t: '査定への導線' },
    { href: `${M}/add`, t: '掲載のご案内' },
  ];
  return (
    <div className="-mx-4 -mt-6 bg-[#F6F8FA] pb-12 text-slate-800">
      <div className="mx-auto max-w-5xl px-4 pt-4">
        <MockNotice>
          全国車買取比較メディア（{MEDIA.host} を想定）のモックです。メディア名「{MEDIA.name}」は<b>仮名</b>です。お店・点数・順位はサンプル／仮置きで、口コミ・実績・件数は載せていません。
        </MockNotice>
      </div>
      <header className="mt-4 border-y border-slate-200 bg-white" data-media-header>
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <Link href={M} className="text-lg font-black text-slate-900">{MEDIA.name}<span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 align-middle text-[11px] font-bold text-amber-800">仮名</span></Link>
            <p className="text-xs text-slate-600">運営：{MEDIA.operator}</p>
          </div>
          <nav aria-label="メディア内" className="-mx-1 flex flex-wrap gap-x-1 gap-y-1 text-sm">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} aria-current={current === n.href ? 'page' : undefined}
                className={`rounded-md px-2 py-1 font-bold ${current === n.href ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}>{n.t}</Link>
            ))}
          </nav>
        </div>
      </header>
      <div className="border-b border-slate-200 bg-slate-50">
        <p className="mx-auto max-w-5xl px-4 py-2 text-xs leading-relaxed text-slate-600" data-disclosure>
          このサイトは BUYMO が運営しています。BUYMO のサービスには「自社サービス」、掲載に費用を受け取るお店には「PR」と表示します。順位は<Link href={`${M}/criteria`} className="font-bold underline">公開している基準</Link>で計算しています。
        </p>
      </div>
      <main className="mx-auto flex max-w-5xl flex-col gap-10 px-4 pt-8">{children}</main>
      <footer className="mx-auto mt-14 max-w-5xl border-t border-slate-300 px-4 pt-6 text-xs leading-relaxed text-slate-600">
        <p className="font-bold text-slate-800">{mediaName()}　運営：{MEDIA.operator}</p>
        <p className="mt-1">掲載の考え方：順位は基準の点数だけで決め、費用の有無で順位を変えません。基準・配点・確認日はランキング基準のページで公開します。</p>
        <p className="mt-1">関連サイト：kaitori.buymo.me（BUYMO 車買取）／buymo.me（BUYMO 本体）</p>
      </footer>
    </div>
  );
}

export function ShopCtas({ shop, medium }: { shop: MediaShop; medium: string }) {
  if (shop.relation === 'self' && shop.cta.satei) {
    return (
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap" data-cta-shop={shop.id}>
        <a href={withUtm(shop.cta.satei, medium)} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-navy-500 px-4 py-3 text-sm font-black text-white">無料査定（約1分）<ArrowRight className="h-4 w-4" aria-hidden /></a>
        {shop.cta.chat && <a href={withUtm(shop.cta.chat, medium)} className="inline-flex items-center justify-center rounded-xl border-2 border-navy-500 bg-white px-4 py-2.5 text-sm font-black text-navy-700">チャットで査定・相談</a>}
        {shop.cta.line && <a href={shop.cta.line} className="inline-flex items-center justify-center rounded-xl bg-[#06C755] px-4 py-3 text-sm font-black text-white">LINEで相談</a>}
      </div>
    );
  }
  return (
    <p className="rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-600" data-cta-shop={shop.id}>
      公式サイトへのボタン（掲載の許諾後に設定）。{shop.relation !== 'none' ? '加盟店・掲載店は BUYMO の問い合わせ窓口につなぐ案です。' : ''}
    </p>
  );
}

export function RankCard({ r, medium, compact = false }: { r: Ranked; medium: string; compact?: boolean }) {
  const s = r.shop;
  const bd = scoreBreakdown(s);
  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" data-rank-card={s.id} data-rank={r.rank ?? 'pending'}>
      <div className="flex items-start gap-3">
        <div className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl text-center ${r.rank ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500'}`}>
          {r.rank ? <><span className="text-lg font-black leading-none">{r.rank}</span><span className="text-[10px] font-bold">位</span></> : <span className="text-[10px] font-bold leading-tight">確認中</span>}
        </div>
        <div className="min-w-0 flex-1">
          <RelationBadge shop={s} />
          <h3 className="mt-1 text-base font-black leading-snug text-slate-900 sm:text-lg"><Link href={`${M}/shop/${s.id}`} className="hover:underline">{s.name}</Link></h3>
          <p className="mt-1 text-sm text-slate-600">{s.summary}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11px] font-bold text-slate-500">基準の点数</p>
          <p className="text-xl font-black tabular-nums text-slate-900">{r.score}<span className="text-xs text-slate-500">/100</span></p>
        </div>
      </div>
      {!compact && (
        <ul className="grid grid-cols-1 gap-x-4 gap-y-1.5 text-xs min-[360px]:grid-cols-2 sm:grid-cols-3" aria-label="点数の内訳">
          {bd.map((b) => (
            <li key={b.key} className="flex flex-col gap-1">
              <span className="flex justify-between gap-2 text-slate-600"><span>{b.label}</span><span className="tabular-nums font-bold text-slate-800">{b.got}/{b.max}{b.unknown && <span className="text-amber-700">＊</span>}</span></span>
              <span className="h-1.5 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-slate-700" style={{ width: `${(b.got / b.max) * 100}%` }} /></span>
            </li>
          ))}
        </ul>
      )}
      {!compact && bd.some((b) => b.unknown) && <p className="text-[11px] text-amber-800">＊ 未確認の項目は0点で計算しています（確認できしだい更新）。</p>}
      {r.rank === null && <p className="text-xs font-bold text-slate-600">必須の項目（事業者情報）が確認できていないため、順位を付けていません。</p>}
      <ShopCtas shop={s} medium={medium} />
    </article>
  );
}
