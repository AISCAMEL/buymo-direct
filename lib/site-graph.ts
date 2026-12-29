import { OPERATOR } from './operator';
import { PHONE_INTL } from './contact';
import { SITE_BASE } from './seo';

/**
 * 事業者・本店・サイトの構造化データ（schema.org）。全ページ共通で layout が 1 つの @graph として出す。
 * 事業者名・住所・電話・メールは lib/operator.ts と lib/contact.ts だけを参照する（ここに直接書かない）。
 * ほかのページから事業者を指すときは orgRef() / @id を使い、別の Organization を作らない。
 */
export const ORG_ID = `${SITE_BASE}/#org`;
export const STORE_ID = `${SITE_BASE}/#store`;
export const WEBSITE_ID = `${SITE_BASE}/#website`;

const address = () => ({
  '@type': 'PostalAddress',
  addressCountry: 'JP',
  postalCode: OPERATOR.postalCode,
  addressRegion: OPERATOR.addressRegion,
  addressLocality: OPERATOR.addressLocality,
  streetAddress: OPERATOR.streetAddress,
});

/** 運営者への参照（単体で読まれても名前が分かるよう name と url も付ける）。 */
export const orgRef = () => ({ '@type': 'Organization', '@id': ORG_ID, name: OPERATOR.brandName, url: SITE_BASE });

export const organizationNode = () => ({
  '@type': 'Organization',
  '@id': ORG_ID,
  name: OPERATOR.brandName,
  legalName: OPERATOR.companyName,
  url: SITE_BASE,
  logo: { '@type': 'ImageObject', url: `${SITE_BASE}/brand/buymo-logo.png`, width: 1089, height: 559 },
  email: OPERATOR.email,
  telephone: PHONE_INTL,
  areaServed: 'JP',
  knowsAbout: [
    '中古車', '中古車の個人間売買', 'ダイレクト販売', 'エスクロー決済',
    '名義変更代行', '車庫証明代行', '陸送', '故障保証', 'マイカーローン', '買取保証',
  ],
  address: address(),
  founder: { '@type': 'Person', name: OPERATOR.representative },
  department: { '@id': STORE_ID },
});

/** 実店舗（Googleビジネスプロフィールと同じ店名・住所）。 */
export const storeNode = () => ({
  '@type': 'AutoDealer',
  '@id': STORE_ID,
  name: OPERATOR.storeName,
  url: `${SITE_BASE}/store/iwaki`,
  email: OPERATOR.email,
  telephone: PHONE_INTL,
  parentOrganization: { '@id': ORG_ID },
  address: address(),
  areaServed: [{ '@type': 'City', name: 'いわき市' }, { '@type': 'State', name: '福島県' }],
});

export const websiteNode = () => ({
  '@type': 'WebSite',
  '@id': WEBSITE_ID,
  url: SITE_BASE,
  name: OPERATOR.serviceName,
  description: 'BUYMOの個人売買と買取査定。エスクロー決済・名義変更代行・買取保証つきで、全国対応。',
  inLanguage: 'ja-JP',
  publisher: { '@id': ORG_ID },
  potentialAction: {
    '@type': 'SearchAction',
    target: { '@type': 'EntryPoint', urlTemplate: `${SITE_BASE}/listings?q={search_term_string}` },
    'query-input': 'required name=search_term_string',
  },
});

export const siteGraphJsonLd = () => ({
  '@context': 'https://schema.org',
  '@graph': [organizationNode(), storeNode(), websiteNode()],
});
