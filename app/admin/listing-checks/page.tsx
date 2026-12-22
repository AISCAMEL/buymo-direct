import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { formatYen } from '@/lib/format';
import { adminSetListingStatus } from '@/app/admin/actions';
import { checkAllListings } from '@/lib/listing-check-run';
import { countByLevel, LEVEL_LABEL, type CheckLevel } from '@/lib/listing-check';

export const dynamic = 'force-dynamic';

const LEVEL_CLASS: Record<CheckLevel, string> = {
  block: 'bg-red-100 text-red-700',
  ask: 'bg-amber-100 text-amber-800',
  fix: 'bg-sky-100 text-sky-700',
};

export default async function AdminListingChecksPage() {
  const supabase = await createClient();
  const all = await checkAllListings(supabase);
  // 非公開（確認中）の車は、出品者が直して指摘が0件になっても、公開に戻すまで必ず出す
  const flagged = all
    .filter((l) => l.findings.length > 0 || l.status === 'draft')
    .sort((a, b) => {
      const ca = countByLevel(a.findings), cb = countByLevel(b.findings);
      return Number(b.status === 'draft') - Number(a.status === 'draft') || cb.block - ca.block || cb.ask - ca.ask || cb.fix - ca.fix;
    });
  const pending = flagged.filter((l) => l.status === 'draft');
  const total = flagged.reduce(
    (acc, l) => {
      const c = countByLevel(l.findings);
      return { block: acc.block + c.block, ask: acc.ask + c.ask, fix: acc.fix + c.fix };
    },
    { block: 0, ask: 0, fix: 0 },
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-black">AI出品監視</h1>
        <p className="mt-1 text-sm text-slate-600">
          公開中の車を毎日点検します。表記（連絡先）は自動で伏せ字、価格・走行などの事実は出品者に確認を依頼、
          連絡先での誘導・相場から極端に安い価格は非公開にして本部確認にまわします。
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="点検した出品" value={all.length} />
        <Stat label="本部確認" value={total.block} tone="text-red-700" />
        <Stat label="出品者に確認" value={total.ask} tone="text-amber-700" />
        <Stat label="表記の修正" value={total.fix} tone="text-sky-700" />
      </div>

      {pending.length > 0 && (
        <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-800">
          非公開にして確認待ちの出品が {pending.length} 件あります。内容を見て「公開に戻す」か、出品者に連絡してください。
        </p>
      )}

      {flagged.length === 0 ? (
        <div className="card p-8 text-center text-sm text-slate-500">いま気になる出品はありません。</div>
      ) : (
        <ul className="space-y-2">
          {flagged.map((l) => (
            <li key={l.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/listings/${l.id}`} className="font-bold hover:underline">{l.title}</Link>
                  <p className="text-sm text-slate-600">
                    {l.maker} {l.model} ・ {formatYen(l.price)}
                    {l.marketMedian ? ` ・ 相場の中央値 ${formatYen(l.marketMedian)}` : ''}
                    {' ・ '}{l.status === 'active' ? '公開中' : '非公開（確認中）'}
                  </p>
                </div>
                {l.status === 'active' ? (
                  <form action={adminSetListingStatus.bind(null, l.id, 'draft')}>
                    <button className="rounded-md border border-amber-300 px-2 py-1 text-xs font-bold text-amber-700">非公開にする</button>
                  </form>
                ) : (
                  <form action={adminSetListingStatus.bind(null, l.id, 'active')}>
                    <button className="rounded-md border border-emerald-300 px-2 py-1 text-xs font-bold text-emerald-700">確認OK・公開に戻す</button>
                  </form>
                )}
              </div>
              {l.findings.length === 0 && (
                <p className="mt-3 text-sm text-slate-600">いまの内容に指摘はありません。確認して問題なければ「公開に戻す」を押してください。</p>
              )}
              <ul className="mt-3 space-y-1.5">
                {l.findings.map((f) => (
                  <li key={f.code} className="flex items-start gap-2 text-sm">
                    <span className={`badge shrink-0 ${LEVEL_CLASS[f.level]}`}>{LEVEL_LABEL[f.level]}</span>
                    <span><b>{f.title}</b> <span className="text-slate-600">{f.detail}</span></span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Stat({ label, value, tone = 'text-navy-700' }: { label: string; value: number; tone?: string }) {
  return (
    <div className="card p-3">
      <p className="text-xs font-bold text-slate-500">{label}</p>
      <p className={`text-2xl font-black tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}
