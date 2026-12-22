import type { Metadata } from 'next';
import Link from 'next/link';
import { DealPanel } from '@/components/deal/DealPanel';
import { DEAL_STAGES, DEAL_STAGE_LABEL, type DealStage } from '@/lib/deal/core';
import { sampleDeal } from '@/lib/deal/sample';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '【導線テスト】専用画面の見本', robots: { index: false, follow: false } };

/** 専用画面の見本（作り物のデータだけ。実在の案件は出ない） */
export default async function DealSamplePage({ searchParams }: { searchParams: Promise<{ stage?: string }> }) {
  const q = (await searchParams).stage;
  const stage: DealStage = [...DEAL_STAGES, 'lost' as const].find((s) => s === q) ?? 'contract';
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-xl font-black sm:text-2xl">契約・引渡し・支払いの進み具合</h1>
      <p className="rounded-xl bg-amber-100 px-4 py-2 text-sm font-bold text-amber-900" data-part="sample-mark">【導線テスト】見本の画面です。実際の案件ではありません。</p>
      <nav className="flex flex-wrap gap-2" aria-label="見本の段階">
        {DEAL_STAGES.map((s) => <Link key={s} href={`/deal/sample?stage=${s}`} aria-current={s === stage ? 'page' : undefined} className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-bold ${s === stage ? 'border-navy-500 bg-navy-500 text-white' : 'bg-white'}`}>{DEAL_STAGE_LABEL[s]}</Link>)}
      </nav>
      <DealPanel view={sampleDeal(stage, new Date()).view} audience="sample" />
    </div>
  );
}
