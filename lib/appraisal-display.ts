// 無料車両査定（appraisal_requests）の結果を、お客様にどう見せるかを1か所で決める。
// 状態（受付中・査定中・査定完了）と金額の表示が食い違わないようにする：
//   - 査定完了のときだけ金額を出す（査定中・受付中に、前回の金額や買取の申込ボタンを出さない）
//   - 金額が無い・0円以下・下限と上限が逆のときは、金額を出さず「金額を確認しています」にする
//   - 新しく金額を作らない（保存されている金額だけを使う）
import { APPRAISAL_ENDED, isAppraisalEnded } from '@/lib/leads/source-status';
import { hqQuote, type AppraisalPricingRow, type HqQuote } from '@/lib/hq-pricing';

const pos = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** 下限・上限がそろっていて、どちらも1円以上、下限≦上限のときだけ金額帯を返す。 */
export function validRange(low: number | null | undefined, high: number | null | undefined): { low: number; high: number } | null {
  return pos(low) && pos(high) && low <= high ? { low, high } : null;
}

export type AppraisalRow = AppraisalPricingRow & { status: string | null };

export type AppraisalDisplay =
  /** 担当者が見直した4つの価格（査定完了） */
  | { kind: 'quote'; quote: HqQuote }
  /** 推定価格の幅だけ（査定完了・旧来の提示） */
  | { kind: 'range'; low: number; high: number }
  /** 受付中・査定中（はじめのAI査定は、妥当な幅のときだけ参考に出す） */
  | { kind: 'waiting'; reviewing: boolean; ai: { low: number; high: number } | null }
  /** 査定完了だが金額が無い・矛盾している → 金額を出さずに確認中とする */
  | { kind: 'checking' }
  /** 対応が終わった査定（成約・見送り・完了）。お申し込みのボタンは出さない */
  | { kind: 'ended'; outcome: (typeof APPRAISAL_ENDED)[number]; range: { low: number; high: number } | null };

export function appraisalDisplay(r: AppraisalRow, now: Date = new Date()): AppraisalDisplay {
  if (isAppraisalEnded(r.status)) return { kind: 'ended', outcome: r.status as (typeof APPRAISAL_ENDED)[number], range: validRange(r.price_low, r.price_high) };
  if (r.status !== 'completed') {
    return { kind: 'waiting', reviewing: r.status === 'in_review', ai: validRange(r.ai_price_low, r.ai_price_high) };
  }
  const range = validRange(r.price_low, r.price_high);
  if (!range) return { kind: 'checking' };
  const q = hqQuote(r, now);
  if (q) return { kind: 'quote', quote: q };
  return { kind: 'range', ...range };
}

export const APPRAISAL_BADGE: Record<AppraisalDisplay['kind'] | 'pending' | 'in_review', { label: string; cls: string }> = {
  pending: { label: '申請受付中', cls: 'bg-amber-100 text-amber-700' },
  in_review: { label: '査定中', cls: 'bg-navy-100 text-navy-700' },
  waiting: { label: '申請受付中', cls: 'bg-amber-100 text-amber-700' },
  quote: { label: '査定完了', cls: 'bg-emerald-100 text-emerald-700' },
  range: { label: '査定完了', cls: 'bg-emerald-100 text-emerald-700' },
  checking: { label: '金額を確認中', cls: 'bg-amber-100 text-amber-700' },
  ended: { label: '完了', cls: 'bg-slate-100 text-slate-600' },
};

export const ENDED_LABEL: Record<(typeof APPRAISAL_ENDED)[number], string> = { won: 'ご成約', lost: '見送り', closed: '完了' };

/** 状態バッジ（金額の表示と同じ判定から出す）。 */
export function appraisalBadge(d: AppraisalDisplay): { label: string; cls: string } {
  if (d.kind === 'waiting') return d.reviewing ? APPRAISAL_BADGE.in_review : APPRAISAL_BADGE.pending;
  if (d.kind === 'ended') return { ...APPRAISAL_BADGE.ended, label: ENDED_LABEL[d.outcome] };
  return APPRAISAL_BADGE[d.kind];
}
