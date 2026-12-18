import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { OpsConsole } from '@/components/ops-core/OpsConsole';

export const metadata: Metadata = { title: '運営画面（テストモード）', robots: { index: false, follow: false } };

// 社内テスト用。本番では開かない（データはブラウザ内だけ）。
export default function SandboxPage() {
  if (process.env.VERCEL_ENV === 'production') notFound();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-bold">運営画面（テストモード）</h1>
        <div className="ml-auto flex flex-wrap gap-2 text-sm">
          <Link href="/sandbox/apply/kaitori" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold">買取査定を申し込む（テスト）</Link>
          <Link href="/sandbox/apply/omakase" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold">おまかせ出品を申し込む（テスト）</Link>
        </div>
      </div>
      <OpsConsole mode="sandbox" />
    </div>
  );
}
