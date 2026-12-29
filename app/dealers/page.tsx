import Link from 'next/link';
import { AREAS } from '@/lib/catalog';
import Image from 'next/image';
import { MapPin, Phone, MessageCircle, ShieldCheck, Store } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { REGIONS, dealerEmptyMessage, filterDealersByArea, groupByRegion, regionOf } from '@/lib/dealer-directory';
import { OPERATOR } from '@/lib/operator';
import { PhoneButton } from '@/components/PhoneButton';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: '全国のBUYMO店舗・掲載店・加盟店｜車の買取・出張査定の相談',
  description: 'BUYMO本店と、お近くのBUYMO掲載店・加盟店に、車の買取・出張査定を直接相談できます。相談は無料、チャットか電話でどうぞ。',
  alternates: { canonical: '/dealers' },
};

// デモ加盟店（lib/demo.ts の DEMO_PRO）は公開一覧に出さない
const DEMO_DEALER_ID = '91a9533c-3245-4f70-b682-b40cb03855f3';

type DealerCard = {
  id: string; name: string; prefecture: string | null; phone: string | null; logo_url: string | null;
  rep_name: string | null; rep_photo_url: string | null; service_area: string | null; tagline: string | null; description: string | null;
};

export default async function DealersPage({ searchParams }: { searchParams: Promise<{ prefecture?: string; region?: string }> }) {
  const { prefecture, region } = await searchParams;
  const supabase = await createClient();

  const cols = 'id, name, prefecture, phone, logo_url, rep_name, rep_photo_url, service_area, tagline, description';
  const first = await supabase.from('dealers').select(cols).eq('status', 'approved').neq('id', DEMO_DEALER_ID).order('name');
  let data: unknown[] | null = first.data;
  if (first.error) {
    // 追加の列が未導入の環境でも一覧は出す
    data = (await supabase.from('dealers').select('id, name, prefecture, phone, logo_url, description').eq('status', 'approved').neq('id', DEMO_DEALER_ID).order('name')).data;
  }
  const all = ((data ?? []) as Partial<DealerCard>[]).map((d) => ({
    rep_name: null, rep_photo_url: null, service_area: null, tagline: null, ...d,
  })) as DealerCard[];

  const prefsWithDealers = new Set(all.map((d) => d.prefecture).filter(Boolean) as string[]);
  const filtered = filterDealersByArea(all, prefecture, region);
  const groups = groupByRegion(filtered);

  return (
    <div className="space-y-8">
      <section className="rounded-3xl bg-navy-700 px-6 py-10 text-white sm:px-10">
        <p className="text-sm font-bold text-accent-300">全国のBUYMO店舗・掲載店・加盟店</p>
        <h1 className="mt-2 text-3xl font-black leading-tight sm:text-4xl">お近くのお店に、<br className="sm:hidden" />直接相談できます。</h1>
        <p className="mt-3 max-w-xl text-sm text-navy-100 sm:text-base">
          車の買取・出張査定・オンライン査定のご相談は、地元のBUYMO掲載店・加盟店へ。相談は無料です。チャットなら、やりとりがすべて記録に残るので安心です。
        </p>
        <PhoneButton variant="onDark" className="mt-5 w-full sm:w-auto" />
        <ul className="mt-5 flex flex-wrap gap-2 text-xs font-bold">
          <li className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5"><MessageCircle className="h-3.5 w-3.5" />チャットで相談</li>
          <li className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5"><Phone className="h-3.5 w-3.5" />電話でも相談できます</li>
          <li className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5"><ShieldCheck className="h-3.5 w-3.5" />査定は本部がチェック</li>
        </ul>
      </section>

      <nav aria-label="地域で探す" className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Chip href="/dealers" on={!prefecture && !region}>全国</Chip>
          {REGIONS.map((r) => (
            <Chip key={r.name} href={`/dealers?region=${encodeURIComponent(r.name)}`} on={region === r.name && !prefecture}>{r.name}</Chip>
          ))}
        </div>
        {(region || prefecture) && (
          <div className="flex flex-wrap gap-1.5">
            {(REGIONS.find((r) => r.name === (region ?? regionOf(prefecture)))?.prefs ?? []).map((p) => (
              prefsWithDealers.has(p) ? (
                <Chip key={p} small href={`/dealers?prefecture=${encodeURIComponent(p)}`} on={prefecture === p}>{p}</Chip>
              ) : (
                <span key={p} className="rounded-full border border-dashed border-slate-200 px-3 py-1 text-xs text-slate-300">{p}</span>
              )
            ))}
          </div>
        )}
        {prefecture && AREAS.some((a) => a.name === prefecture) && (
          <Link href={`/area/${AREAS.find((a) => a.name === prefecture)!.slug}`} className="inline-block text-sm font-bold text-accent-600 hover:underline">
            {prefecture}の車買取について →
          </Link>
        )}
      </nav>

      {/* 本店（全国・東北・福島県のときに表示） */}
      {(!prefecture && !region) || prefecture === OPERATOR.addressRegion || (!prefecture && region === regionOf(OPERATOR.addressRegion)) ? (
        <section>
          <h2 className="h-accent mb-3 text-lg font-black text-navy-800">本店</h2>
          <Link href="/store/iwaki" className="card card-accent flex flex-col gap-2 border-navy-200 p-5 transition hover:shadow-md sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-start gap-3">
              {OPERATOR.storeManager.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={OPERATOR.storeManager.photo} alt={`店長 ${OPERATOR.storeManager.name}`} className="h-14 w-14 shrink-0 rounded-full object-cover" />
              ) : (
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-navy-800 text-white"><Store className="h-7 w-7" /></span>
              )}
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2 font-black text-navy-800">{OPERATOR.storeName}<span className="rounded-full bg-gold-500 px-2 py-0.5 text-[10px] font-black text-navy-900">本店</span></span>
                <span className="mt-0.5 flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3 w-3 shrink-0" />{OPERATOR.address}</span>
                {OPERATOR.storeManager.name && <span className="mt-0.5 block text-xs text-slate-500">店長：{OPERATOR.storeManager.name}</span>}
                <span className="mt-0.5 block text-xs text-slate-500">運営：{OPERATOR.companyName}／オンライン査定は全国対応</span>
              </span>
            </span>
            <span className="text-sm font-bold text-accent-600">本店のページを見る →</span>
          </Link>
        </section>
      ) : null}

      {filtered.length === 0 ? (
        <div className="card cta-strong p-8 text-center">
          <p className="font-bold">{dealerEmptyMessage(prefecture, region)}</p>
          <p className="mt-1 text-sm text-slate-500">本部が直接ご相談をお受けします。無料の査定からどうぞ。</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link href="/listings/valuation" className="btn-accent">無料で査定する</Link>
            <Link href="/dealers" className="btn-mustard">全国の掲載店・加盟店を見る</Link>
          </div>
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.region}>
            <h2 className="h-accent mb-3 text-lg font-black text-navy-800">{g.region}<span className="ml-2 text-sm font-bold text-slate-400">{g.items.length}店</span></h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {g.items.map((d) => (
                <li key={d.id} className="card card-accent flex flex-col p-4">
                  <Link href={`/dealers/${d.id}`} className="flex items-start gap-3">
                    <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full bg-slate-100">
                      {(d.rep_photo_url || d.logo_url) ? (
                        <Image src={(d.rep_photo_url || d.logo_url)!} alt="" fill sizes="56px" className="object-cover" />
                      ) : (
                        <Store className="absolute inset-0 m-auto h-6 w-6 text-slate-300" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-black leading-snug hover:underline">{d.name}</span>
                      <span className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3 w-3 shrink-0" />{d.service_area || d.prefecture || '地域未設定'}
                      </span>
                      {d.rep_name && <span className="mt-0.5 block text-xs text-slate-500">店長：{d.rep_name}</span>}
                    </span>
                  </Link>
                  {(d.tagline || d.description) && (
                    <p className="mt-2 line-clamp-2 text-sm text-slate-600">{d.tagline || d.description}</p>
                  )}
                  <div className="mt-auto flex gap-2 pt-3">
                    <Link href={`/dealers/${d.id}#consult`} className="btn-accent flex-1 justify-center text-sm">
                      <MessageCircle className="h-4 w-4" />無料で相談
                    </Link>
                    {d.phone && (
                      <a href={`tel:${d.phone.replace(/[^0-9+]/g, '')}`} className="btn-outline text-sm" aria-label={`${d.name}に電話する`}>
                        <Phone className="h-4 w-4" />電話
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <section className="rounded-2xl bg-slate-50 p-5 text-sm text-slate-600">
        <p className="font-bold text-navy-800">BUYMO掲載店・加盟店とは</p>
        <p className="mt-1">
          BUYMOに在庫を掲載する販売店です。無料登録・審査を経た掲載店と、買取案件の配分・研修・優先表示のある加盟店があります。
          査定額は本部がチェックし、契約前に金額・入金日・キャンセルの条件を書面でご説明します。引き渡し後の理由のない減額はしません。
        </p>
        <p className="mt-3">
          販売店の方は、無料登録・掲載無料の掲載店から始められます。 <Link href="/for-shops" className="font-bold text-navy-600 underline">掲載店募集を見る</Link>
        </p>
      </section>
    </div>
  );
}

function Chip({ href, on, small, children }: { href: string; on: boolean; small?: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={`rounded-full border font-bold ${small ? 'px-3 py-1 text-xs' : 'px-4 py-1.5 text-sm'} ${on ? 'border-navy-600 bg-navy-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
    >
      {children}
    </Link>
  );
}
