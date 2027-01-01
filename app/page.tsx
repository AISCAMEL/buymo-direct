import Link from 'next/link';
import Image from 'next/image';
import { ShieldCheck, FileCheck2, BadgeCheck, ChevronRight, BookOpen, Store } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { ListingGrid } from '@/components/ListingGrid';
import { favoritedSet } from '@/lib/favorites';
import { COLUMNS } from '@/lib/columns';
import { getCachedFeaturedListings } from '@/lib/cache';
import { HomeValuationCarFields } from '@/components/HomeValuationCarFields';
import type { ListingWithImages } from '@/lib/types';
import { PhoneButton } from '@/components/PhoneButton';
import { EscrowCampaignBanner } from '@/components/EscrowCampaignBanner';
import { EscrowCampaignHomeBanner } from '@/components/EscrowCampaignHomeBanner';

// title・description・OGP は app/layout.tsx の既定（トップ用）を使う。canonical だけここで指定する（layout に書くと全ページに引き継がれるため）。
export const metadata = { alternates: { canonical: '/' } };

export const revalidate = 300; // ISR: home page rebuilds at most once per 5 minutes

// シンプル化モック（トップページ）どおりの構成：
// ヒーロー（大ボタン3つ）→ BUYMOでできること → 個人売買の新着＋安心3点 → 買取査定フォーム → 加盟店募集 → コラム
// 架空の車両・レビューは出さない（新着は実データのみ）。

const PILLARS = [
  { href: '/listings', img: '/images/buymo/buy-card.webp', title: '個人売買', sub: 'オーナーから直接買う・直接売る。中間マージンなし。', cta: '車を探す・出品する' },
  { href: '/listings/valuation', img: '/images/buymo/sell-appraisal.webp', title: '買取査定', sub: '約1分の入力で、買取額の目安が分かる。', cta: '無料で査定する' },
  { href: '/referral', img: '/images/buymo/sell-card.webp', title: '紹介する', sub: '知り合いを紹介して、成約で5,000円分のギフト。', cta: '紹介のしかたを見る' },
  { href: '/for-shops', img: '/images/buymo/dealer-atmosphere.webp', title: '掲載店募集', sub: '販売店は無料登録・掲載無料。問い合わせが来た分だけ。', cta: '掲載店について' },
];

// 公開中の車が0件の間は「車を探す」を前に出さず、査定と出品を案内する（1台でも公開されると通常の構成に戻る）
const SELL_PILLAR = { href: '/sell', img: '/images/buymo/buy-card.webp', title: '出品する', sub: '買いたい人へ直接売る。売れなかったときの買取保証つき。', cta: '出品のしかたを見る' };

const GUIDES = [
  { href: '/market', label: '市場価格くらべ', sub: '大手サイトなどの相場と比べる' },
  { href: '/documents/pictures', label: '写真の撮り方ガイド', sub: '出品・査定に使う写真のコツ' },
  { href: '/transport', label: '陸送・車の輸送', sub: '料金の目安とお申し込み' },
  { href: '/skills', label: 'サービス一覧', sub: '車のプロに依頼できること' },
];

const SAFETY = [
  { icon: ShieldCheck, title: 'エスクロー決済', desc: '代金は第三者が一時お預かり。車が届いてから支払い確定。' },
  { icon: FileCheck2, title: '名義変更を代行', desc: '書類作成から陸運局の手続きまでおまかせ。' },
  { icon: BadgeCheck, title: '買取保証つき', desc: '売れなかったときも、BUYMOが買い取ります。' },
];

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 25 }, (_, i) => CURRENT_YEAR - i);

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // 実データのみ表示（出品が無いときは「入荷待ち」）
  const listings: ListingWithImages[] = await getCachedFeaturedListings();
  const hasStock = listings.length > 0;
  const pillars = hasStock ? PILLARS : [PILLARS[1], SELL_PILLAR, ...PILLARS.slice(2)];
  const favoritedIds = await favoritedSet(supabase, user?.id, listings.map((l) => l.id));

  return (
    <>
      <EscrowCampaignBanner className="-mx-4 -mt-6 mb-6 px-4 pt-3" />
      <div className="-mx-4 -mt-6">
        {/* ── 1. ヒーロー（大ボタン3つ） ── */}
        <section className="relative overflow-hidden bg-navy-800 text-white">
          <Image
            src="/images/buymo/hero-premium.webp"
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover opacity-40"
          />
          <div className="relative mx-auto flex max-w-6xl flex-col gap-5 px-5 py-14 sm:py-24">
            <p className="text-xs font-bold tracking-widest text-accent-200 sm:text-sm">クルマの売り買いを、シンプルに</p>
            <h1 className="text-[32px] font-black leading-tight sm:text-5xl">
              {hasStock ? <>買うのも、売るのも、<br />BUYMOでひとつに。</> : <>愛車を売るなら、<br />査定も出品もBUYMO。</>}
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-white/85 sm:text-lg">
              {hasStock
                ? '個人どうしの売買も、プロの買取査定も。代金はエスクローで守られ、名義変更も代行します。'
                : 'まずは約1分で買取額の目安を確認。買いたい人へ直接売る出品も、買取保証つきで始められます。'}
            </p>
            <div className="mt-2 grid gap-3 sm:flex sm:flex-wrap">
              {hasStock ? (
                <Link href="/listings" className="rounded-2xl bg-white px-6 py-4 text-center text-base font-black text-navy-800 hover:bg-slate-100">
                  車を探す（個人売買）
                </Link>
              ) : (
                <Link href="/listings/valuation" className="rounded-2xl bg-accent-500 px-6 py-4 text-center text-base font-black text-white hover:bg-accent-600">
                  無料で買取査定（約1分）
                </Link>
              )}
              <Link href="/sell" className="rounded-2xl bg-white px-6 py-4 text-center text-base font-black text-navy-800 hover:bg-slate-100">
                車を出品する
              </Link>
              {hasStock && (
                <Link href="/listings/valuation" className="rounded-2xl bg-accent-500 px-6 py-4 text-center text-base font-black text-white hover:bg-accent-600">
                  無料で買取査定
                </Link>
              )}
            </div>
            <Link href="/sell/omakase" className="self-start text-sm font-bold text-white underline underline-offset-4 hover:text-accent-200 sm:text-base">
              おまかせ出品：写真と情報を送るだけ →
            </Link>
            <PhoneButton variant="onDark" className="mt-3 w-full sm:w-auto" />
          </div>
        </section>

        {/* ── 1.5 エスクロー手数料半額キャンペーンのバナー（期間中・設定ONのときだけ。2027-03-31 23:59:59 JST まで） ── */}
        <EscrowCampaignHomeBanner className="bg-[#F5F8F8] px-4 pt-8 sm:pt-12 [&>a]:mx-auto [&>a]:max-w-6xl" />

        {/* ── 2. BUYMOでできること ── */}
        <section className="bg-[#F5F8F8] px-4 pb-4 pt-12 sm:pt-16">
          <div className="mx-auto max-w-6xl">
            <h2 className="h-accent mb-6 text-2xl font-black text-navy-800 sm:text-3xl">BUYMOでできること</h2>
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {pillars.map((p) => (
                <Link key={p.title} href={p.href} className="card card-accent group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-md">
                  <div className="relative h-24 sm:h-36">
                    <Image src={p.img} alt="" fill sizes="(max-width: 1024px) 50vw, 25vw" className="object-cover" />
                  </div>
                  <div className="flex flex-1 flex-col gap-1 p-3 sm:p-5">
                    <span className="text-base font-black text-navy-800 sm:text-lg">{p.title}</span>
                    <span className="hidden text-sm leading-relaxed text-slate-500 sm:block">{p.sub}</span>
                    <span className="mt-auto pt-1 text-xs font-black text-accent-600 sm:text-sm">{p.cta} →</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ── 3. 個人売買｜新着の車＋安心3点 ── */}
        <section className="bg-[#F5F8F8] px-4 py-12 sm:py-14">
          <div className="mx-auto max-w-6xl">
            <div className="mb-5 flex items-end justify-between gap-2">
              <h2 className="h-accent text-2xl font-black text-navy-800 sm:text-3xl">{hasStock ? '個人売買｜新着の車' : '個人売買｜いま出品を受け付けています'}</h2>
              {hasStock && <Link href="/listings" className="flex shrink-0 items-center gap-0.5 text-sm font-bold text-accent-600 hover:underline">
                すべての車を見る <ChevronRight className="h-4 w-4" />
              </Link>}
            </div>
            {hasStock ? (
              <ListingGrid listings={listings} favoritedIds={favoritedIds} loggedIn={!!user} />
            ) : (
              <div className="card flex flex-col items-center gap-3 p-8 text-center sm:p-12">
                <h3 className="text-lg font-black text-navy-700">あなたの車を、買いたい人へ直接</h3>
                <p className="max-w-lg text-sm leading-relaxed text-slate-600">質問に答えるだけの「かんたん出品」と、写真と情報を送るだけの「おまかせ出品」から選べます。売れなかったときは、BUYMOが買い取る買取保証つきです。</p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  <Link href="/sell" className="btn-primary px-5 py-2.5 text-sm">車を出品する</Link>
                  <Link href="/sell/omakase" className="btn-mustard px-5 py-2.5 text-sm">おまかせ出品</Link>
                </div>
              </div>
            )}
            <div className="card card-accent mt-6 grid gap-5 p-6 sm:grid-cols-3">
              {SAFETY.map(({ icon: Icon, title, desc }, i) => (
                <div key={title} className="flex flex-col gap-1">
                  <span className="flex items-center gap-1.5 text-xs font-black text-accent-600"><Icon className="h-4 w-4" />安心 {i + 1}</span>
                  <b className="text-navy-800">{title}</b>
                  <span className="text-sm leading-relaxed text-slate-500">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── 4. 買取査定フォーム ── */}
        <section className="bg-navy-500 px-4 py-14 text-white sm:py-16">
          <div className="mx-auto flex max-w-6xl flex-col gap-8 lg:flex-row lg:items-center">
            <div className="flex flex-col gap-3 lg:flex-1">
              <p className="text-xs font-bold tracking-widest text-accent-200">買取査定</p>
              <h2 className="h-accent text-2xl font-black leading-snug sm:text-4xl">いくらで売れるか、<br />まずは無料で査定。</h2>
              <p className="text-sm leading-relaxed text-white/85 sm:text-base">メーカー・車種・年式を入れるだけ。買取額の目安が約1分で分かります。</p>
            </div>
            <form action="/listings/valuation" method="get" className="cta-strong grid gap-3 rounded-[18px] bg-white p-5 text-navy-800 sm:grid-cols-3 lg:flex-1">
              <HomeValuationCarFields />
              <label className="flex flex-col gap-1 text-xs font-bold">
                年式
                <select name="year" className="input" defaultValue="">
                  <option value="">選択してください</option>
                  {YEARS.map((y) => <option key={y} value={y}>{y}年</option>)}
                </select>
              </label>
              <button type="submit" className="rounded-xl bg-navy-800 px-4 py-4 text-base font-black text-white hover:bg-navy-900 sm:col-span-3">
                無料で査定する（約1分）
              </button>
            </form>
          </div>
        </section>

        {/* ── 5. 掲載店募集（Direct側の動線。FC募集は /fc） ── */}
        <section className="bg-white px-4 py-14 sm:py-16">
          <div className="mx-auto flex max-w-6xl flex-col gap-5 rounded-[20px] bg-navy-800 p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-10">
            <div className="flex flex-col gap-2">
              <p className="flex items-center gap-1.5 text-xs font-black tracking-widest text-gold-500"><Store className="h-4 w-4" />BUYMO掲載店募集</p>
              <h2 className="h-accent text-2xl font-black leading-snug sm:text-3xl">販売店は無料登録・掲載無料から</h2>
              <p className="max-w-2xl text-sm leading-relaxed text-white/80">
                在庫の掲載は無料で、課金はお客様から問い合わせが来た分だけ。固定費はありません。FC加盟店をご希望の方は<Link href="/fc" className="font-bold text-gold-500 underline">FC加盟店募集ページ</Link>をご覧ください。
              </p>
            </div>
            <Link href="/for-shops" className="inline-flex shrink-0 items-center justify-center gap-1 rounded-2xl bg-gold-500 px-6 py-4 text-sm font-black text-navy-900 hover:opacity-90">
              無料登録・審査申込 <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
        </section>

        {/* ── 6. コラム（SEO・AI検索向け） ── */}
        <section className="bg-[#F5F9F8] px-4 py-14 sm:py-16">
          <div className="mx-auto max-w-6xl">
            <div className="mb-6 flex items-end justify-between">
              <div className="h-accent"><h2 className="flex items-center gap-1.5 text-2xl font-black text-navy-800 sm:text-3xl"><BookOpen className="h-6 w-6 text-accent-600" />クルマの売り買いコラム</h2></div>
              <Link href="/column" className="shrink-0 text-sm font-bold text-accent-600 hover:underline">すべての記事を見る →</Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {COLUMNS.slice(0, 4).map((c) => (
                <Link key={c.slug} href={`/column/${c.slug}`} className="card card-accent group flex flex-col p-5 transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
                  <span className="badge-accent mb-2">{c.cat}</span>
                  <h3 className="line-clamp-3 text-sm font-bold text-navy-800 group-hover:text-accent-600">{c.title}</h3>
                  <span className="mt-3 text-xs font-bold text-accent-600">続きを読む →</span>
                </Link>
              ))}
            </div>
            <h2 className="mb-3 mt-10 text-lg font-black text-navy-800">調べる・準備する</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {GUIDES.map((g) => (
                <Link key={g.href} href={g.href} className="rounded-xl border border-slate-200 bg-white px-4 py-3 transition hover:border-accent-500">
                  <b className="block text-sm text-navy-800">{g.label}</b>
                  <span className="text-xs leading-relaxed text-slate-500">{g.sub}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
