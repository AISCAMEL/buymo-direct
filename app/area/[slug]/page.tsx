import { notFound } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import type { Metadata } from 'next';
import { ChevronRight, MapPin, Camera, BadgeJapaneseYen, Wrench, FileCheck2, Store, Handshake } from 'lucide-react';
import { createClient } from '@supabase/supabase-js';
import { ListingGrid } from '@/components/ListingGrid';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { DEFAULT_OG_IMAGE, SITE_BASE, itemListJsonLd, faqPageJsonLd } from '@/lib/seo';
import { orgRef } from '@/lib/site-graph';
import { AREAS, AREA_BY_SLUG, GENRES, CROSS_GENRE_SLUGS, CROSS_AREA_SLUGS } from '@/lib/catalog';
import { AREA_CITIES } from '@/lib/area-cities';
import { OPERATOR } from '@/lib/operator';
import type { ListingWithImages } from '@/lib/types';
import { PhoneButton } from '@/components/PhoneButton';

// エリアページ＝「〇〇県の車買取」（旧サイトの同じURLの内容を引き継ぐ。検索で「〇〇県 車買取」に出るためのページ）
// 中古車（個人売買）の在庫は、その下に出す。架空の買取実績は載せない。

export const revalidate = 3600;

type Params = Promise<{ slug: string }>;

const DEMO_DEALER_ID = '91a9533c-3245-4f70-b682-b40cb03855f3';
const POPULAR_GENRES = ['haisha', 'jiko', 'fudou', 'hiace', 'landcruiser', 'keitora', 'kei', 'wheel'];

export async function generateStaticParams() {
  return AREAS.map((a) => ({ slug: a.slug }));
}

function cityText(slug: string, n = 3): string {
  const c = AREA_CITIES[slug] ?? [];
  return c.slice(0, n).join('・');
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const area = AREA_BY_SLUG[slug];
  if (!area) return { title: '見つかりません' };
  const BASE = SITE_BASE;
  const cities = cityText(slug);
  const desc = slug === 'fukushima' ? `${area.name}で車を個人売買するならBUYMO。買取保証つきで出品でき、エスクロー決済・名義変更までオンラインで完結。本店はいわき市。買取をご希望の方は、買取額の目安も無料で確認できます。` : `${area.name}の車買取ならBUYMO。${cities ? `${cities}をはじめ` : ''}${area.name}全域に対応。写真を送るだけの無料査定でネット完結、事故車・不動車・ローン中の車もOK。手数料0円、名義変更などの手続きも代行します。`;
  // 福島県の「車買取・無料査定」は kaitori.buymo.me/area が受け持つ。ここは個人売買・出品の案内にする
  const local = slug === 'fukushima';
  const title = local ? `${area.name}の中古車 個人売買・出品｜ダイレクト販売` : `${area.name}の車買取・無料査定｜${area.name}全域対応`;
  return {
    title,
    description: desc,
    alternates: { canonical: `${BASE}/area/${slug}` },
    openGraph: { title: `${title} | BUYMO`, description: desc, url: `${BASE}/area/${slug}`, images: [DEFAULT_OG_IMAGE] },
  };
}

function faqsFor(name: string, cities: string, hasDealer: boolean) {
  const f = [
    { q: `${name}の対応エリアはどこまでですか？`, a: `${cities ? `${cities}など` : ''}${name}全域に対応しています。写真を送るだけの査定はオンラインで完結するので、郊外や周辺の地域でもお申し込みいただけます。` },
    { q: '査定に費用はかかりますか？', a: '査定は無料です。名義変更などの手続きの代行にも、手数料はいただきません。' },
    { q: `事故車や動かない車も${name}で買い取ってもらえますか？`, a: 'はい。事故車・不動車・過走行の車・ローンが残っている車も買取の対象です。他社で値段がつかなかった車もご相談ください。' },
    { q: '買取金額はいつ振り込まれますか？', a: 'ご契約と必要書類・車両の確認がすんだあと、指定の口座にお振り込みします。日数は査定の際にご案内します。' },
  ];
  if (hasDealer) {
    f.push({ q: `${name}の加盟店に直接相談できますか？`, a: `できます。このページの「${name}のBUYMO加盟店」から、近くの加盟店に直接メッセージで相談できます。` });
  }
  return f;
}

export default async function AreaPage({ params }: { params: Params }) {
  const { slug } = await params;
  const area = AREA_BY_SLUG[slug];
  if (!area) notFound();

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const [listingsR, dealersR] = await Promise.all([
    supabase
      .from('listings')
      .select('*, listing_images(*), profiles!listings_seller_id_fkey(id, display_name, prefecture, avatar_url)', { count: 'exact' })
      .eq('status', 'active')
      .eq('prefecture', area.name)
      .order('created_at', { ascending: false })
      .limit(8),
    supabase
      .from('dealers')
      .select('id, name, description')
      .eq('status', 'approved')
      .eq('prefecture', area.name)
      .neq('id', DEMO_DEALER_ID)
      .order('name')
      .limit(6),
  ]);

  const listings = (listingsR.data ?? []) as unknown as ListingWithImages[];
  const count = listingsR.count ?? 0;
  const dealers = (dealersR.error ? [] : dealersR.data ?? []) as { id: string; name: string; description: string | null }[];
  const cities = AREA_CITIES[slug] ?? [];
  const cityLead = cityText(slug);
  const siblings = AREAS.filter((a) => a.region === area.region && a.slug !== area.slug);
  const local = slug === 'fukushima'; // 福島県の車買取は kaitori.buymo.me が受け持つ
  const genres = POPULAR_GENRES.map((s) => GENRES.find((g) => g.slug === s)).filter(Boolean) as typeof GENRES;
  const faqs = faqsFor(area.name, cityLead, dealers.length > 0);
  const BASE = SITE_BASE;

  const REASONS = [
    { icon: Camera, t: '写真を送るだけで査定', d: `来店も訪問も不要。${area.name}のどこからでも、スマホで写真を送れば査定できます。` },
    { icon: BadgeJapaneseYen, t: '手数料0円', d: '査定料、名義変更などの手続きの代行料はいただきません。' },
    { icon: Wrench, t: '事故車・不動車もOK', d: '動かない車、修復歴のある車、ローンが残っている車も買取の対象です。' },
    { icon: FileCheck2, t: '手続きはおまかせ', d: '名義変更や必要書類の準備まで、BUYMOがサポートします。' },
    { icon: Handshake, t: '個人売買で高く売る道も', d: 'BUYMOの個人売買に出せば、買取保証つきで直接販売もできます。' },
    { icon: Store, t: '近くの加盟店に相談', d: dealers.length > 0 ? `${area.name}のBUYMO加盟店に、直接相談できます。` : '全国のBUYMO加盟店に、メッセージで直接相談できます。' },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Service',
            name: local ? `${area.name}の中古車の個人売買` : `${area.name}の車買取`,
            serviceType: local ? '中古車の個人売買・ダイレクト販売' : '車買取・無料査定',
            provider: orgRef(),
            areaServed: { '@type': 'AdministrativeArea', name: area.name },
            url: `${BASE}/area/${slug}`,
          }),
        }}
      />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqPageJsonLd(faqs, `${BASE}/area/${slug}`)) }} />
      {listings.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(itemListJsonLd(`${area.name}の中古車`, listings.map((l) => `${SITE_BASE}/listings/${l.id}`))),
          }}
        />
      )}
      <div className="space-y-10">
        <Breadcrumbs
          items={[
            { name: 'ホーム', url: `${BASE}/` },
            { name: '対応エリア', url: `${BASE}/area` },
            { name: local ? `${area.name}の個人売買・出品` : `${area.name}の車買取`, url: `${BASE}/area/${slug}` },
          ]}
        />

        {/* ヒーロー */}
        <section className="relative overflow-hidden rounded-2xl bg-navy-800">
          <Image src={`/area/${slug}.jpg`} alt={local ? `${area.name}の中古車の個人売買` : `${area.name}の車買取`} fill priority sizes="100vw" className="object-cover opacity-40" />
          <div className="relative px-6 py-12 text-white sm:py-16">
            <p className="mb-2 flex items-center gap-1 text-xs font-bold tracking-widest text-accent-200"><MapPin className="h-4 w-4" />{area.region}・{area.name}の{local ? '個人売買・出品' : '車買取'}</p>
            <h1 className="text-3xl font-black leading-tight sm:text-4xl">{local ? `${area.name}の中古車の個人売買・出品は` : `${area.name}の車買取・査定は`}<br className="sm:hidden" />BUYMO</h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
              {local
                ? `買いたい方へ直接売る出品は、買取保証つき。エスクロー決済・名義変更までオンラインで進められます。すぐに売りたい方は、買取額の目安も無料で確認できます。`
                : `${cityLead ? `${cityLead}をはじめ、` : ''}${area.name}全域で、写真を送るだけの無料査定。事故車・不動車・古い車もご相談ください。手数料0円、名義変更などの手続きも代行します。`}
            </p>
            <div className="mt-5 grid gap-3 sm:flex">
              <Link href="/listings/valuation" className="rounded-2xl bg-accent-500 px-6 py-4 text-center text-base font-black text-white hover:bg-accent-600">
                無料で査定する（約1分）
              </Link>
              <Link href={`/listings?prefs=${encodeURIComponent(area.name)}`} className="rounded-2xl bg-white px-6 py-4 text-center text-base font-black text-navy-800 hover:bg-slate-100">
                {area.name}の中古車を見る
              </Link>
            </div>
            <PhoneButton variant="onDark" className="mt-3 w-full sm:w-auto" />
          </div>
        </section>

        {/* 特徴 */}
        <section className="max-w-3xl">
          <h2 className="mb-3 text-2xl font-black text-navy-800">{area.name}での{local ? '個人売買・買取' : '買取'}の特徴</h2>
          <p className="leading-relaxed text-slate-700">
            BUYMOは{area.region}・{area.name}にお住まいの方に向けて、写真を送るだけで完結するオンライン査定を行っています。
            来店は不要で、名義変更などの面倒な手続きも無料で代行します。独自の販売ルート（個人売買・業者オークション）で中間コストをおさえ、{area.name}でも相場に見合った査定をめざします。
            {cityLead ? `${cityLead}などの主要都市はもちろん、郊外や周辺の地域もお気軽にご相談ください。` : ''}
          </p>
        </section>

        {/* 主な対応エリア */}
        {cities.length > 0 && (
          <section>
            <h2 className="mb-3 text-2xl font-black text-navy-800">{area.name}の主な対応エリア</h2>
            <ul className="flex flex-wrap gap-2">
              {cities.map((c) => (
                <li key={c} className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-sm font-bold text-slate-700">{c}</li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-slate-500">上記以外の{area.name}内の地域も対応しています。記載のない市区町村もお問い合わせください。</p>
          </section>
        )}

        {/* 本店（福島県のページだけ） */}
        {area.slug === 'fukushima' && (
          <section className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-6 w-6 shrink-0 text-navy-500" />
              <div>
                <h2 className="text-xl font-black text-navy-800"><Link href="/store/iwaki" className="hover:underline">{OPERATOR.storeName}</Link></h2>
                <p className="mt-1 text-sm text-slate-700">{OPERATOR.address}</p>
                <p className="mt-1 text-xs text-slate-500">運営：{OPERATOR.companyName}／{OPERATOR.antiqueDealerLicense}。査定はオンラインで24時間受付。来店なしで進められます。</p>
                <a href="https://kaitori.buymo.me/area" className="mt-1 inline-block text-sm font-bold text-accent-600 hover:underline">福島県の車買取・無料査定（市町村ごとの案内）→</a>
              </div>
            </div>
            <Link href="/store/iwaki" className="btn-outline shrink-0 justify-center">本店のページを見る</Link>
          </section>
        )}

        {/* 選ばれる理由 */}
        <section className="rounded-[18px] bg-[#F5F8F8] p-5 sm:p-8">
          <h2 className="mb-5 text-2xl font-black text-navy-800">{area.name}でBUYMOが選ばれる理由</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {REASONS.map(({ icon: Icon, t, d }) => (
              <div key={t} className="card flex flex-col gap-1 p-5">
                <Icon className="h-6 w-6 text-navy-500" />
                <b className="text-navy-800">{t}</b>
                <span className="text-sm leading-relaxed text-slate-600">{d}</span>
              </div>
            ))}
          </div>
        </section>

        {/* 加盟店 */}
        {dealers.length > 0 && (
          <section>
            <h2 className="mb-3 text-2xl font-black text-navy-800">{area.name}のBUYMO加盟店</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {dealers.map((d) => (
                <Link key={d.id} href={`/dealers/${d.id}`} className="card flex flex-col gap-1 p-4 transition hover:shadow-md">
                  <b className="text-navy-800">{d.name}</b>
                  {d.description && <span className="line-clamp-2 text-sm text-slate-500">{d.description}</span>}
                  <span className="mt-1 text-xs font-black text-accent-600">相談する →</span>
                </Link>
              ))}
            </div>
            <Link href="/dealers" className="mt-3 inline-block text-sm font-bold text-accent-600 hover:underline">全国の加盟店を見る →</Link>
          </section>
        )}

        {/* 人気の買取ジャンル */}
        <section>
          <h2 className="mb-2 text-2xl font-black text-navy-800">{area.name}で人気の買取ジャンル</h2>
          <p className="mb-3 text-sm text-slate-600">廃車・事故車から人気の車種・パーツまで、状態を問わずご相談ください。</p>
          <div className="flex flex-wrap gap-2">
            {genres.map((g) => {
              const cross = CROSS_GENRE_SLUGS.includes(g.slug) && CROSS_AREA_SLUGS.includes(slug);
              return (
                <Link key={g.slug} href={cross ? `/genre/${g.slug}/${slug}` : `/genre/${g.slug}`}
                  className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-sm font-bold text-slate-700 transition hover:border-accent-500 hover:text-accent-600">
                  {cross ? `${area.name}の${g.buyback}` : g.buyback}
                </Link>
              );
            })}
            <Link href="/genre" className="rounded-full px-4 py-1.5 text-sm font-bold text-accent-600 hover:underline">買取ジャンル一覧 →</Link>
          </div>
        </section>

        {/* よくある質問 */}
        <section className="max-w-3xl">
          <h2 className="mb-3 text-2xl font-black text-navy-800">{area.name}の{local ? '出品・買取' : '車買取'} よくある質問</h2>
          <div className="space-y-2">
            {faqs.map((f) => (
              <details key={f.q} className="card p-4">
                <summary className="cursor-pointer font-bold text-navy-800">{f.q}</summary>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* 個人売買の在庫 */}
        <section>
          <div className="mb-4 flex items-end justify-between gap-2">
            <h2 className="text-2xl font-black text-navy-800">{area.name}の中古車（個人売買）<span className="ml-2 text-sm font-bold text-slate-500">{count}台</span></h2>
            {count > 8 && (
              <Link href={`/listings?prefs=${encodeURIComponent(area.name)}`} className="flex shrink-0 items-center gap-0.5 text-sm font-bold text-accent-600 hover:underline">すべて見る <ChevronRight className="h-4 w-4" /></Link>
            )}
          </div>
          {listings.length > 0 ? (
            <ListingGrid listings={listings} loggedIn={false} />
          ) : (
            <div className="card flex flex-col items-center gap-3 p-8 text-center text-sm text-slate-500">
              いま{area.name}の出品はありません。あなたの車を出品してみませんか？
              <Link href="/sell" className="btn-primary text-sm">車を出品する</Link>
            </div>
          )}
        </section>

        {/* 近くのエリア */}
        <section>
          <h2 className="mb-3 text-xl font-black text-navy-800">{area.region}の対応エリア</h2>
          <div className="flex flex-wrap gap-2">
            {siblings.map((a) => (
              <Link key={a.slug} href={`/area/${a.slug}`}
                className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-sm font-bold text-slate-600 transition hover:border-accent-500 hover:text-accent-600">
                {a.slug === 'fukushima' ? `${a.name}の個人売買・出品` : `${a.name}の車買取`}
              </Link>
            ))}
          </div>
          <div className="mt-4"><Link href="/area" className="text-sm font-bold text-accent-600 hover:underline">全国の対応エリアを見る →</Link></div>
        </section>

        {/* しめ */}
        <section className="flex flex-col gap-4 rounded-[20px] bg-navy-800 p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-10">
          <div>
            <h2 className="text-2xl font-black">{area.name}で車を売るならBUYMOへ</h2>
            <p className="mt-1 text-sm text-white/80">かんたん入力の無料査定。写真を送るだけで、ネットで完結します。</p>
          </div>
          <Link href="/listings/valuation" className="inline-flex shrink-0 items-center justify-center gap-1 rounded-2xl bg-gold-500 px-6 py-4 text-base font-black text-navy-900 hover:opacity-90">
            無料で査定する <ChevronRight className="h-4 w-4" />
          </Link>
          <PhoneButton variant="onDark" className="shrink-0" />
        </section>
      </div>
    </>
  );
}
