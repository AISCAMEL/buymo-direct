import Link from 'next/link';
import Image from 'next/image';
import type { Metadata } from 'next';
import { MapPin, ChevronRight } from 'lucide-react';
import { AREAS, AREA_REGIONS } from '@/lib/catalog';

export const revalidate = 3600;

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://buymo.me';

export const metadata: Metadata = {
  title: '対応エリア一覧｜全国47都道府県の車買取・無料査定',
  description: '全国47都道府県の車買取ならBUYMO。写真を送るだけの無料査定でネット完結、事故車・不動車もOK。お住まいの都道府県の対応エリア・加盟店・中古車をチェックできます。',
  alternates: { canonical: `${BASE}/area` },
};

export default function AreaIndexPage() {
  return (
    <div className="space-y-10">
      {/* ヒーロー */}
      <section className="relative overflow-hidden rounded-2xl">
        <Image src="/area/tokyo.jpg" alt="" fill priority sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-navy-900/85 to-navy-700/60" />
        <div className="relative px-6 py-12 text-white">
          <p className="mb-2 flex items-center gap-1 text-sm font-bold text-accent-200"><MapPin className="h-4 w-4" />対応エリア</p>
          <h1 className="text-3xl font-black sm:text-4xl">全国47都道府県の車買取</h1>
          <p className="mt-2 max-w-xl text-white/85">お住まいの都道府県を選んでください。写真を送るだけの無料査定で、全国どこでもネット完結。地域の加盟店や中古車も見られます。</p>
        </div>
      </section>

      {AREA_REGIONS.map((region) => {
        const areas = AREAS.filter((a) => a.region === region);
        if (areas.length === 0) return null;
        return (
          <section key={region}>
            <h2 className="mb-3 text-lg font-black">{region}</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {areas.map((a) => (
                <Link
                  key={a.slug}
                  href={`/area/${a.slug}`}
                  className="group relative overflow-hidden rounded-xl shadow-sm ring-1 ring-slate-200 transition hover:shadow-md"
                >
                  <div className="relative aspect-[4/3]">
                    <Image
                      src={`/area/${a.slug}.jpg`}
                      alt={`${a.name}の車買取`}
                      fill
                      loading="lazy"
                      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                      className="object-cover transition duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between px-3 py-2">
                      <span className="font-black text-white drop-shadow">{a.name}<span className="sr-only">の車買取</span></span>
                      <ChevronRight className="h-4 w-4 text-white/90 transition group-hover:translate-x-0.5" />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
