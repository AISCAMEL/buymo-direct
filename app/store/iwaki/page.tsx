import Link from 'next/link';
import type { Metadata } from 'next';
import { Phone, MapPin, Mail, Clock, ShieldCheck, Building2, Camera, Truck, FileCheck2, MessagesSquare, ChevronRight, Store } from 'lucide-react';
import { OPERATOR } from '@/lib/operator';
import { PHONE_DISPLAY, PHONE_HOURS, PHONE_INTL } from '@/lib/contact';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { SITE_BASE } from '@/lib/seo';
import { PhoneButton } from '@/components/PhoneButton';

// BUYMO 福島いわき本店のページ（Googleビジネスプロフィールの「ウェブサイト」に設定するURL）。
// 店名・住所はGoogleの登録と一字一句そろえる（lib/operator.ts）。

const URL_PATH = '/store/iwaki';
const OA_ID = process.env.NEXT_PUBLIC_LINE_OA_ID || '@964nkhyl';

export const metadata: Metadata = {
  title: `${OPERATOR.storeName}｜いわき市の車買取・無料査定`,
  description: `${OPERATOR.storeName}（${OPERATOR.companyName}）。${OPERATOR.address}。いわき市を中心に福島県の車買取に対応。写真を送るだけのオンライン査定で、来店なしで進められます。`,
  alternates: { canonical: URL_PATH },
};

const CITIES = ['平', '小名浜', '四倉', '勿来', '内郷', '常磐', '好間', '植田', '泉', '湯本', '久之浜', '小川'];

const SERVICES = [
  { icon: Camera, t: '写真でオンライン査定', d: 'スマホで撮った写真と車の情報を送るだけ。AIの目安のあと、本部が金額を見直してご提示します。' },
  { icon: Truck, t: '引き取り', d: 'ご契約後、お車の引き取りに伺います。動かない車・車検切れの車もご相談ください。' },
  { icon: FileCheck2, t: '名義変更の手続き', d: '名義変更などの書類の手続きを代行します。必要な書類もご案内します。' },
  { icon: Store, t: 'ダイレクト販売', d: '買取のほか、BUYMOで買いたい人に直接売る方法も選べます。' },
];

export default function IwakiStorePage() {
  const mapQuery = encodeURIComponent(OPERATOR.address);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'AutoDealer',
    '@id': `${SITE_BASE}/#store`,
    name: OPERATOR.storeName,
    url: `${SITE_BASE}${URL_PATH}`,
    email: OPERATOR.email,
    telephone: OPERATOR.phoneIntl,
    contactPoint: [{
      '@type': 'ContactPoint',
      telephone: PHONE_INTL,
      contactType: 'customer service',
      availableLanguage: 'ja',
      hoursAvailable: { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], opens: '00:00', closes: '23:59' },
    }],
    ...(OPERATOR.googleBusiness.profileUrl ? { sameAs: [OPERATOR.googleBusiness.profileUrl] } : {}),
    parentOrganization: { '@id': `${SITE_BASE}/#org` },
    address: {
      '@type': 'PostalAddress',
      addressCountry: 'JP',
      postalCode: OPERATOR.postalCode,
      addressRegion: OPERATOR.addressRegion,
      addressLocality: OPERATOR.addressLocality,
      streetAddress: OPERATOR.streetAddress,
    },
    areaServed: [{ '@type': 'City', name: 'いわき市' }, { '@type': 'State', name: '福島県' }],
    ...(OPERATOR.storeManager.name && OPERATOR.storeManager.photo
      ? { image: `${SITE_BASE}${OPERATOR.storeManager.photo}`, employee: { '@type': 'Person', name: OPERATOR.storeManager.name, jobTitle: '店長', image: `${SITE_BASE}${OPERATOR.storeManager.photo}` } }
      : {}),
  };

  const ROWS = [
    { icon: Store, k: '店舗名', v: OPERATOR.storeName },
    { icon: MapPin, k: '所在地', v: OPERATOR.address },
    { icon: Building2, k: '運営会社', v: OPERATOR.companyName },
    { icon: ShieldCheck, k: '古物商許可', v: OPERATOR.antiqueDealerLicense },
    { icon: Phone, k: '電話', v: `${PHONE_DISPLAY}（${PHONE_HOURS}）` },
    { icon: Mail, k: 'メール', v: OPERATOR.email },
    { icon: Clock, k: '受付', v: OPERATOR.businessHours },
  ];

  return (
    <div className="space-y-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <Breadcrumbs items={[{ name: 'ホーム', url: SITE_BASE }, { name: '店舗・加盟店', url: `${SITE_BASE}/dealers` }, { name: OPERATOR.storeName, url: `${SITE_BASE}${URL_PATH}` }]} />

      <section className="rounded-3xl bg-navy-800 px-6 py-10 text-white sm:px-10">
        <p className="text-sm font-bold text-accent-200">BUYMO 本店</p>
        <h1 className="mt-2 text-3xl font-black leading-tight sm:text-4xl">{OPERATOR.storeName}</h1>
        <p className="mt-3 max-w-xl text-sm text-white/85 sm:text-base">
          いわき市を中心に、福島県の車買取をお受けしています。査定は写真を送るだけのオンラインで、24時間受付。来店なしで進められます。
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/listings/valuation" className="btn-accent">無料で査定する</Link>
          <a href={`https://line.me/R/oaMessage/${encodeURIComponent(OA_ID)}/`} className="inline-flex items-center gap-1.5 rounded-xl bg-[#06C755] px-4 py-2.5 text-sm font-black text-white hover:opacity-90">
            <MessagesSquare className="h-4 w-4" />LINEで相談
          </a>
        </div>
        <PhoneButton variant="onDark" className="mt-3 w-full sm:w-auto" />
      </section>

      {/* 店長 */}
      {OPERATOR.storeManager.name && OPERATOR.storeManager.photo && (
        <section className="card flex flex-col items-center gap-4 p-6 text-center sm:flex-row sm:text-left">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={OPERATOR.storeManager.photo} alt={`店長 ${OPERATOR.storeManager.name}`} className="h-28 w-28 shrink-0 rounded-full object-cover shadow ring-4 ring-white" />
          <div>
            <p className="text-xs font-bold text-slate-400">店長</p>
            <p className="text-xl font-black text-navy-800">{OPERATOR.storeManager.name}</p>
            {OPERATOR.storeManager.message && <p className="mt-1 text-sm leading-relaxed text-slate-600">{OPERATOR.storeManager.message}</p>}
          </div>
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="card p-5 sm:p-6">
          <h2 className="mb-3 text-xl font-black text-navy-800">店舗情報</h2>
          <dl className="divide-y divide-slate-100 text-sm">
            {ROWS.map(({ icon: Icon, k, v }) => (
              <div key={k} className="flex gap-3 py-2.5">
                <dt className="flex w-24 shrink-0 items-center gap-1.5 font-bold text-slate-500"><Icon className="h-4 w-4 text-navy-400" />{k}</dt>
                <dd className="min-w-0 text-slate-800">{v}</dd>
              </div>
            ))}
          </dl>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`}
            target="_blank"
            rel="noreferrer"
            className="btn-outline mt-4 w-full justify-center sm:w-auto"
          >
            <MapPin className="h-4 w-4" />地図で所在地を見る
          </a>
          {(OPERATOR.googleBusiness.profileUrl || OPERATOR.googleBusiness.reviewUrl) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {OPERATOR.googleBusiness.profileUrl && (
                <a href={OPERATOR.googleBusiness.profileUrl} target="_blank" rel="noreferrer" className="btn-outline text-sm">Googleで口コミを見る</a>
              )}
              {OPERATOR.googleBusiness.reviewUrl && (
                <a href={OPERATOR.googleBusiness.reviewUrl} target="_blank" rel="noreferrer" className="btn-outline text-sm">口コミを書く</a>
              )}
            </div>
          )}
        </div>
        <div className="card p-5 sm:p-6">
          <h2 className="mb-3 text-xl font-black text-navy-800">主な対応エリア</h2>
          <ul className="flex flex-wrap gap-2">
            {CITIES.map((c) => (
              <li key={c} className="rounded-full border border-slate-200 bg-white px-3 py-1 text-sm font-bold text-slate-700">{c}</li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-slate-600">いわき市全域と福島県内に対応しています。県外のお車も、オンライン査定と全国の加盟店でお受けします。</p>
          <div className="mt-3 flex flex-col gap-1.5 text-sm font-bold">
            <Link href="/area/fukushima" className="text-accent-600 hover:underline">福島県の車買取について →</Link>
            <Link href="/dealers" className="text-accent-600 hover:underline">全国の店舗・加盟店を見る →</Link>
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-2xl font-black text-navy-800">本店でお受けしていること</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {SERVICES.map(({ icon: Icon, t, d }) => (
            <div key={t} className="card flex gap-3 p-4">
              <Icon className="mt-0.5 h-6 w-6 shrink-0 text-navy-500" />
              <div>
                <b className="text-navy-800">{t}</b>
                <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{d}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <Link href="/listings/valuation" className="flex items-center justify-between rounded-[18px] bg-accent-500 px-6 py-5 text-white hover:bg-accent-600">
        <span>
          <span className="block text-lg font-black">まずは無料でAI査定</span>
          <span className="text-sm text-white/85">約3分。結果はその場で出ます。</span>
        </span>
        <ChevronRight className="h-6 w-6" />
      </Link>
    </div>
  );
}
