import { STAGES, STAGE_TEXT, type StatusCase } from '@/lib/case-status';
import { formatReceiptNumber } from '@/lib/receipt';

const yen = (n: number) => `${Math.round(n).toLocaleString('ja-JP')}円`;

/** 申込1件の進み具合（受付 → 査定中 → 査定額 → … → 完了） */
export function StatusCard({ c }: { c: StatusCase }) {
  const steps: readonly string[] = c.steps ?? (c.kind === 'site' && c.step < 3 ? STAGES.slice(0, 3) : STAGES);
  return (
    <div className="card space-y-3 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-lg font-black text-navy-800">{c.title}</p>
        <p className="text-xs text-slate-500">{formatReceiptNumber(c.kind === 'board' ? c.id : c.no) ? `受付番号 ${formatReceiptNumber(c.kind === 'board' ? c.id : c.no)}` : ''}　{c.date}</p>
      </div>
      {c.step < 0 ? (
        <p className="rounded-lg bg-slate-100 p-3 text-sm font-bold text-slate-600">{c.stage === '見送り' ? STAGE_TEXT['見送り'] : c.text ?? STAGE_TEXT['見送り']}</p>
      ) : (
        <>
          <ol className="flex flex-wrap gap-1.5" aria-label="進み具合">
            {steps.map((s, i) => (
              <li key={s} aria-current={i === c.step ? 'step' : undefined}
                className={`rounded-full px-2.5 py-1 text-xs font-bold ${i < c.step ? 'bg-accent-100 text-accent-700' : i === c.step ? 'bg-accent-600 text-white' : 'bg-slate-100 text-slate-400'}`}>
                {i < c.step ? '✓ ' : ''}{s}
              </li>
            ))}
          </ol>
          <p className="text-sm text-slate-700"><b>いまの状況：{c.stage}</b><br />{c.text ?? STAGE_TEXT[c.stage] ?? ''}</p>
        </>
      )}
      {c.listingUrl && <p><a href={c.listingUrl} className="btn-outline w-full sm:w-auto" data-part="listing-link">出品ページを見る</a></p>}
      {c.dealUrl && <p><a href={c.dealUrl} className="btn-gold w-full sm:w-auto" data-part="deal-link">専用画面で、次にやることを見る</a></p>}
      {c.amount ? <p className="text-sm">査定額：<b className="text-lg text-navy-800">{yen(c.amount)}</b></p> : null}
      {c.range ? <p className="text-sm">ご提示した金額：<b className="text-navy-800">{yen(c.range.low)}〜{yen(c.range.high)}</b></p> : null}
    </div>
  );
}
