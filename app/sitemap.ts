import type { MetadataRoute } from 'next';
import { createClient } from '@supabase/supabase-js';
import { MAKERS, BODY_TYPES } from '@/lib/constants';
import { GENRES, AREAS, CROSS_GENRE_SLUGS, CROSS_AREA_SLUGS } from '@/lib/catalog';
import { COLUMNS, COLUMN_CATEGORIES } from '@/lib/columns';
import { loadDbColumns } from '@/lib/columns-db';
import { PUBLIC_PAGES } from '@/lib/public-pages';
import { RECRUIT_GENRES } from '@/lib/recruit-genres';
import { SITE_BASE } from '@/lib/seo';

const BASE = SITE_BASE;

// 新しい出品・コラム・店舗を、次のデプロイを待たずに載せる（以前はビルド時の内容のまま固定されていた）。
export const revalidate = 3600;

// デモ加盟店（app/dealers/page.tsx と同じ）。公開一覧に出さないのでサイトマップにも載せない
const DEMO_DEALER_ID = '91a9533c-3245-4f70-b682-b40cb03855f3';

// lastModified は、実際の更新日時が分かるもの（出品・講座・コラム）だけに付ける。
// 生成した時刻を全ページに付けると「毎回更新された」という誤った情報になり、検索エンジンに信用されなくなる。
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const [{ data: listings }, { data: lessons }, { data: dealers }, dbColumns] = await Promise.all([
    supabase.from('listings').select('id, updated_at').eq('status', 'active'),
    supabase.from('learning_contents').select('slug, updated_at').eq('published', true),
    supabase.from('dealers').select('id').eq('status', 'approved').neq('id', DEMO_DEALER_ID),
    loadDbColumns(1000),
  ]);

  const staticPages: MetadataRoute.Sitemap = PUBLIC_PAGES.map((p) => ({
    url: `${BASE}${p.path}`, changeFrequency: p.freq, priority: p.priority,
  }));

  const recruitPages: MetadataRoute.Sitemap = RECRUIT_GENRES.map((g) => ({
    url: `${BASE}/recruit/${g.key}`, changeFrequency: 'monthly', priority: 0.4,
  }));

  const lessonPages: MetadataRoute.Sitemap = (lessons ?? []).map((l) => ({
    url: `${BASE}/learn/${l.slug}`, lastModified: new Date(l.updated_at), changeFrequency: 'monthly', priority: 0.5,
  }));

  const makerPages: MetadataRoute.Sitemap = Object.keys(MAKERS).map((maker) => ({
    url: `${BASE}/makers/${encodeURIComponent(maker)}`, changeFrequency: 'daily', priority: 0.7,
  }));

  const bodyPages: MetadataRoute.Sitemap = BODY_TYPES.map((body) => ({
    url: `${BASE}/body/${encodeURIComponent(body)}`, changeFrequency: 'daily', priority: 0.7,
  }));

  const genrePages: MetadataRoute.Sitemap = GENRES.map((g) => ({
    url: `${BASE}/genre/${g.slug}`, changeFrequency: 'daily', priority: 0.8,
  }));

  const crossPages: MetadataRoute.Sitemap = [];
  for (const g of CROSS_GENRE_SLUGS) for (const a of CROSS_AREA_SLUGS) {
    crossPages.push({ url: `${BASE}/genre/${g}/${a}`, changeFrequency: 'weekly', priority: 0.6 });
  }

  const areaPages: MetadataRoute.Sitemap = AREAS.map((a) => ({
    url: `${BASE}/area/${a.slug}`, changeFrequency: 'daily', priority: 0.7,
  }));

  const staticSlugs = new Set(COLUMNS.map((c) => c.slug));
  const columnPages: MetadataRoute.Sitemap = [
    ...COLUMNS.map((c) => ({
      url: `${BASE}/column/${c.slug}`, changeFrequency: 'monthly' as const, priority: 0.6,
    })),
    ...dbColumns.filter((c) => !staticSlugs.has(c.slug)).map((c) => ({
      url: `${BASE}/column/${encodeURIComponent(c.slug)}`, lastModified: new Date(c.published_at), changeFrequency: 'monthly' as const, priority: 0.6,
    })),
    ...COLUMN_CATEGORIES.map((cat) => ({
      url: `${BASE}/column/category/${encodeURIComponent(cat)}`, changeFrequency: 'weekly' as const, priority: 0.5,
    })),
  ];

  const dealerPages: MetadataRoute.Sitemap = (dealers ?? []).map((d) => ({
    url: `${BASE}/dealers/${d.id}`, changeFrequency: 'weekly', priority: 0.5,
  }));

  const listingPages: MetadataRoute.Sitemap = (listings ?? []).map((l) => ({
    url: `${BASE}/listings/${l.id}`, lastModified: new Date(l.updated_at), changeFrequency: 'weekly', priority: 0.6,
  }));

  return [
    ...staticPages, ...recruitPages, ...lessonPages, ...makerPages, ...bodyPages,
    ...genrePages, ...crossPages, ...areaPages, ...columnPages,
    ...dealerPages, ...listingPages,
  ];
}
