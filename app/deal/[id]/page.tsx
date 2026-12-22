import type { Metadata } from 'next';
import Link from 'next/link';
import { DealPanel } from '@/components/deal/DealPanel';
import { isDealId, loadDealForViewer } from '@/lib/deal/service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '契約・引渡し・支払いの進み具合', robots: { index: false, follow: false }, referrer: 'no-referrer' };

/** お客様の専用画面。本人のログインか、メール・申込状況のリンクで開いた人だけに見せる */
export default async function DealPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = isDealId(id) ? await loadDealForViewer(id) : null;
  if (!r) {
    // 案件があるかどうかは伝えない（ほかの人の案件番号を試されても同じ表示）
    return (
      <div className="card mx-auto max-w-xl space-y-3 p-6" data-part="deal-denied">
        <h1 className="text-xl font-black">この画面を開けません</h1>
        <p className="text-sm leading-relaxed">申込状況のページでご本人の確認をしていただくと、専用画面を開けます。会員の方は、ログインしても開けます。</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/status" className="btn-primary">申込状況を確認する</Link>
          <Link href="/login?redirect=/dashboard/deals" className="btn-outline">ログインする</Link>
        </div>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-xl font-black sm:text-2xl">契約・引渡し・支払いの進み具合</h1>
      {r.view.isTest && <p className="rounded-xl bg-amber-100 px-4 py-2 text-sm font-bold text-amber-900">【導線テスト】動作確認用の案件です。実際の取引ではありません。</p>}
      <DealPanel view={r.view} audience="customer" via={r.via} />
      {r.via === 'login' && <p><Link href="/dashboard/deals" className="text-sm font-bold underline">お手続き中の案件の一覧へ</Link></p>}
    </div>
  );
}
