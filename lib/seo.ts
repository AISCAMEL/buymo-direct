/**
 * 検索エンジン・SNS・AIに出す正式なURL（sitemap・robots・llms.txt・canonical・OGP・構造化データ・フィード）。
 * 環境変数 NEXT_PUBLIC_SITE_URL が buymo-direct.vercel.app などでも、ここは buymo.me に固定する。
 * （電話・メール・決済などの受け口のURLは、これまでどおり環境変数を使う）
 */
export const SITE_BASE = 'https://buymo.me';

/** 既定のOGP画像（新ロゴ）。openGraph を個別に指定するページは images が親から継承されないため、これを明示する。 */
export const DEFAULT_OG_IMAGE = { url: '/brand/og-default.png', width: 1200, height: 630, alt: 'BUYMO ダイレクト' };

export type Crumb = { name: string; url: string };

/** BreadcrumbList 構造化データ（絶対URL推奨）。 */
export function breadcrumbJsonLd(items: Crumb[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      item: c.url,
    })),
  };
}

/** コレクション（車両一覧）の ItemList 構造化データ。 */
export function itemListJsonLd(name: string, urls: string[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    numberOfItems: urls.length,
    itemListElement: urls.map((url, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url,
    })),
  };
}

/** FAQPage 構造化データ。ページに実際に表示している Q&A と同じ配列を渡すこと。url を渡すとサイト・運営者（layout の @graph）とつながる。 */
export function faqPageJsonLd(faqs: { q: string; a: string }[], url?: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    ...(url ? { '@id': `${url}#faq`, url, inLanguage: 'ja-JP', isPartOf: { '@id': `${SITE_BASE}/#website` }, publisher: { '@id': `${SITE_BASE}/#org` } } : {}),
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}
