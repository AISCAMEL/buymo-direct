import { notFound } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import type { Metadata } from 'next';
import { ChevronRight } from 'lucide-react';
import { COLUMNS, COLUMN_BY_SLUG, columnThumb } from '@/lib/columns';
import { getDbColumn } from '@/lib/columns-db';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { DEFAULT_OG_IMAGE, SITE_BASE } from '@/lib/seo';
import { orgRef } from '@/lib/site-graph';

export const revalidate = 600;
export const dynamicParams = true; // DB生成コラム（静的paramsに無いslug）も動的に表示

type Params = Promise<{ slug: string }>;

type Article = { title: string; meta: string; cat: string; html: string; thumb: string };

/** 静的コラム → なければDBコラム の順で取得。 */
async function loadArticle(slug: string): Promise<Article | null> {
  const s = COLUMN_BY_SLUG[slug];
  if (s) return { title: s.title, meta: s.meta, cat: s.cat, html: s.html, thumb: columnThumb(s.cat) };
  const d = await getDbColumn(slug);
  if (d) return { title: d.title, meta: d.meta, cat: d.cat, html: d.html, thumb: d.thumb_url || columnThumb(d.cat) };
  return null;
}

export async function generateStaticParams() {
  return COLUMNS.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const c = await loadArticle(slug);
  if (!c) return { title: '見つかりません' };
  const BASE = SITE_BASE;
  return {
    title: c.title,
    description: c.meta,
    alternates: { canonical: `${BASE}/column/${slug}` },
    openGraph: { title: c.title, description: c.meta, url: `${BASE}/column/${slug}`, type: 'article', images: [DEFAULT_OG_IMAGE] },
  };
}

export default async function ColumnArticlePage({ params }: { params: Params }) {
  const { slug } = await params;
  const c = await loadArticle(slug);
  if (!c) notFound();

  const BASE = SITE_BASE;
  // 同カテゴリを優先し、足りなければ他カテゴリで補完（最大4件）
  const sameCat = COLUMNS.filter((x) => x.slug !== slug && x.cat === c.cat);
  const otherCat = COLUMNS.filter((x) => x.slug !== slug && x.cat !== c.cat);
  const others = [...sameCat, ...otherCat].slice(0, 4);
  const enc = encodeURIComponent(c.cat);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: c.title,
            description: c.meta,
            articleSection: c.cat,
            url: `${BASE}/column/${slug}`,
            mainEntityOfPage: `${BASE}/column/${slug}`,
            image: `${BASE}${DEFAULT_OG_IMAGE.url}`,
            inLanguage: 'ja-JP',
            author: orgRef(),
            publisher: orgRef(),
          }),
        }}
      />
      <article className="mx-auto max-w-3xl">
        <div className="mb-4">
          <Breadcrumbs
            items={[
              { name: 'ホーム', url: `${BASE}/` },
              { name: 'コラム', url: `${BASE}/column` },
              { name: c.cat, url: `${BASE}/column/category/${enc}` },
              { name: c.title, url: `${BASE}/column/${slug}` },
            ]}
          />
        </div>
        <Link href={`/column/category/${enc}`} className="mb-2 inline-flex items-center rounded-full bg-accent-50 px-2.5 py-0.5 text-xs font-bold text-accent-600 hover:bg-accent-100">{c.cat}</Link>
        <h1 className="text-2xl font-black leading-snug text-navy-900 sm:text-3xl">{c.title}</h1>

        <div className="relative mt-5 aspect-[16/9] overflow-hidden rounded-2xl bg-slate-100">
          <Image src={c.thumb} alt="" fill sizes="(max-width:768px) 100vw, 768px" className="object-cover" priority />
        </div>

        <div className="column-body mt-6" dangerouslySetInnerHTML={{ __html: c.html }} />

        {/* CTA */}
        <div className="mt-8 rounded-2xl bg-navy-50 p-6 text-center">
          <p className="font-black text-navy-800">まずは無料査定から</p>
          <p className="mt-1 text-sm text-slate-600">写真を送るだけ。直接取引は手数料0円・買取保証つき。エスクロー決済も選べます（利用時は手数料あり）。</p>
          <div className="mt-4 flex justify-center gap-2">
            <Link href="/listings/valuation" className="btn-gold">無料査定を申し込む</Link>
            <Link href="/sell" className="btn-outline">クルマを出品する</Link>
          </div>
        </div>

        {/* 関連記事 */}
        <section className="mt-10">
          <h2 className="mb-3 text-lg font-black">関連記事</h2>
          <ul className="space-y-2">
            {others.map((o) => (
              <li key={o.slug}>
                <Link href={`/column/${o.slug}`} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-navy-700 transition hover:border-accent-400 hover:text-accent-600">
                  <span className="line-clamp-1">{o.title}</span>
                  <ChevronRight className="h-4 w-4 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </article>
    </>
  );
}
