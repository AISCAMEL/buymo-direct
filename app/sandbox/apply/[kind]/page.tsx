import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ApplyForm } from '@/components/ops-core/ApplyForm';
import { APPLICATION_KIND_LABEL } from '@/lib/ops-core/types';

export const metadata: Metadata = { title: '申込（テストモード）', robots: { index: false, follow: false } };
export function generateStaticParams() { return [{ kind: 'kaitori' }, { kind: 'omakase' }]; }

export default async function SandboxApply({ params }: { params: Promise<{ kind: string }> }) {
  if (process.env.VERCEL_ENV === 'production') notFound();
  const { kind } = await params;
  if (kind !== 'kaitori' && kind !== 'omakase') notFound();
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <p className="text-sm"><Link href="/sandbox" className="underline">運営画面（テスト）へ戻る</Link></p>
      <h1 className="text-xl font-bold">{APPLICATION_KIND_LABEL[kind]}の申込（テストモード）</h1>
      <ApplyForm kind={kind} mode="sandbox" />
    </div>
  );
}
