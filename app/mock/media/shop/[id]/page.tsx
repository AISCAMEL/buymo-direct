import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FactMark, MediaFrame, M, RelationBadge, ShopCtas, ReviewNote } from '@/components/MediaMock';
import { MEDIA, MEDIA_SHOPS, PREFS, RELATION_LABEL, rankShops, scoreBreakdown, shopById } from '@/lib/media-mock';
import { PUBLISHED_GENRES } from '@/lib/kaitori-genres';

export const dynamicParams = false;
export const generateStaticParams = () => MEDIA_SHOPS.map((s) => ({ id: s.id }));
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return { title: `${shopById((await params).id)?.name ?? ''}｜${MEDIA.name}（仮名）モック`, robots: { index: false, follow: false } };
}

export default async function MediaShopMock({ params }: { params: Promise<{ id: string }> }) {
  const s = shopById((await params).id);
  if (!s) notFound();
  const r = rankShops().find((x) => x.shop.id === s.id)!;
  const rel = RELATION_LABEL[s.relation];
  const f = s.facts;
  const rows: [string, React.ReactNode][] = [
    ['事業者情報（古物商許可番号・所在地）', <FactMark key="b" f={f.business} />],
    ['ネットで無料査定', <FactMark key="o" f={f.onlineFree} />],
    ['氏名・電話番号なしで目安が分かる', <FactMark key="n" f={f.noPersonalInfo} />],
    ['電話で相談', <FactMark key="p" f={f.contacts.phone} />],
    ['チャットで相談', <FactMark key="c" f={f.contacts.chat} />],
    ['LINEで相談', <FactMark key="l" f={f.contacts.line} />],
    ['必要書類・流れの説明', <FactMark key="pr" f={f.process} />],
    ['手数料の有無の記載', <FactMark key="fe" f={f.feeStated} />],
    ['キャンセル条件の記載', <FactMark key="ca" f={f.cancelStated} />],
  ];
  return (
    <MediaFrame>
      <section className="flex flex-col gap-3">
        <nav aria-label="パンくず" className="text-xs text-slate-500"><Link href={M} className="underline">トップ</Link> › <Link href={`${M}/ranking`} className="underline">全国ランキング</Link> › 買取店の詳細</nav>
        <RelationBadge shop={s} />
        <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">{s.name}</h1>
        {rel && <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700" data-relation-note>{rel.label}：{rel.note}</p>}
        <p className="text-sm text-slate-700">{s.summary}</p>
        <p className="text-sm"><b>全国ランキング：</b>{r.rank ? `${r.rank}位（${r.score}点・サンプル）` : '確認中（順位なし）'}</p>
      </section>
      <section aria-labelledby="facts" className="flex flex-col gap-3">
        <h2 id="facts" className="text-xl font-black text-slate-900">公式サイトで確かめた事実</h2>
        <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {rows.map(([k, v]) => <div key={k} className="flex items-center justify-between gap-3 px-4 py-2.5"><dt className="text-sm text-slate-700">{k}</dt><dd className="shrink-0">{v}</dd></div>)}
        </dl>
        <p className="text-xs text-slate-600">出どころ：{s.source}／確認日：{s.checkedAt ?? '未確認（公開前に記入）'}</p>
        {s.relation === 'self' && <ReviewNote>BUYMO の手数料・キャンセル条件を、公式サイトにどう書くか（今は「未確認」で0点）</ReviewNote>}
      </section>
      <section aria-labelledby="pts" className="flex flex-col gap-2">
        <h2 id="pts" className="text-xl font-black text-slate-900">点数の内訳</h2>
        <ul className="grid gap-2 sm:grid-cols-2">{scoreBreakdown(s).map((b) => <li key={b.key} className="flex justify-between rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm"><span>{b.label}</span><b className="tabular-nums">{b.got}/{b.max}</b></li>)}</ul>
      </section>
      <section aria-labelledby="area" className="flex flex-col gap-2 text-sm text-slate-700">
        <h2 id="area" className="text-xl font-black text-slate-900">対応エリア・ジャンル</h2>
        <p>エリア：{s.prefs.includes('all') ? '全国' : s.prefs.map((p) => PREFS[p] ?? p).join('・')}</p>
        <p>ジャンル：{s.genres.map((g) => PUBLISHED_GENRES.find((x) => x.slug === g)?.label ?? g).join('・')}</p>
      </section>
      <section aria-labelledby="cta" className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <h2 id="cta" className="font-black text-slate-900">このお店に相談する</h2>
        <ShopCtas shop={s} medium="shop" />
        <p className="text-xs text-slate-500">口コミ・買取実績は載せていません（確認できる実データが無いため）。</p>
      </section>
    </MediaFrame>
  );
}
