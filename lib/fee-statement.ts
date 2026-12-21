// 手数料の締め請求（本部 → 加盟店）の共通定義。

export type StatementStatus = 'draft' | 'issued' | 'paid' | 'cancelled';

export const STATEMENT_STATUS_LABEL: Record<StatementStatus, string> = {
  draft: '下書き', issued: '発行済', paid: '入金済', cancelled: 'キャンセル',
};
export const STATEMENT_STATUS_CLS: Record<StatementStatus, string> = {
  draft: 'bg-slate-100 text-slate-500',
  issued: 'bg-blue-100 text-blue-700',
  paid: 'bg-emerald-100 text-emerald-700',
  cancelled: 'bg-slate-100 text-slate-400',
};

/** STMT-000001 形式。 */
export function formatStatementNo(no: number | null | undefined): string {
  if (no == null) return 'STMT-—';
  return 'STMT-' + String(no).padStart(6, '0');
}

/** 締め日を算出（closingDay: 0=末日, 1〜28=その日）。基準月は date の日本時間の月。 */
export function closingDateFor(date: Date, closingDay: number): string {
  const jst = new Date(date.getTime() + 9 * 3600_000);
  const y = jst.getUTCFullYear();
  const m = jst.getUTCMonth();
  const d = !closingDay || closingDay <= 0
    ? new Date(Date.UTC(y, m + 1, 0)) // 当月末日
    : new Date(Date.UTC(y, m, Math.min(closingDay, 28)));
  return d.toISOString().slice(0, 10);
}

/** 締め日（YYYY-MM-DD）の翌日0時（日本時間）。この時刻より前の手数料が締めの対象。日付が不正なら null。 */
export function closingEndExclusive(periodEnd: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(periodEnd)) return null;
  const t = Date.parse(`${periodEnd}T00:00:00+09:00`);
  return Number.isFinite(t) ? new Date(t + 86_400_000).toISOString() : null;
}

/** 締め請求の状態を変えられるか。キャンセル済みは変えられない（内訳を未請求に戻し、次の締めで請求し直すため）。 */
export function canSetStatementStatus(from: string, to: string): boolean {
  if (to === 'paid') return from === 'issued' || from === 'draft';
  if (to === 'cancelled') return from === 'issued' || from === 'draft' || from === 'paid';
  return false;
}
