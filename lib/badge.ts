// 件数バッジの表記をそろえる（0件は出さない・100件以上は 99+。通知ベルと同じ）。
export const BADGE_MAX = 99;

/** バッジに出す文字。0件以下・不正な値は null（バッジを出さない）。 */
export function badgeText(n: number | null | undefined): string | null {
  const v = typeof n === 'number' && Number.isFinite(n) ? Math.floor(n) : 0;
  if (v <= 0) return null;
  return v > BADGE_MAX ? `${BADGE_MAX}+` : String(v);
}

/** 読み上げ用の件数（バッジの表記と同じ区切り：100件以上は「99件以上」）。 */
export function countLabel(n: number | null | undefined): string {
  const v = typeof n === 'number' && Number.isFinite(n) ? Math.floor(n) : 0;
  if (v <= 0) return '0件';
  return v > BADGE_MAX ? `${BADGE_MAX}件以上` : `${v}件`;
}

/** 「マイページ（未読メッセージ 3件）」のような読み上げ用ラベル。0件なら名前だけ。 */
export function labelWithCount(name: string, what: string, n: number | null | undefined): string {
  return badgeText(n) ? `${name}（${what} ${countLabel(n)}）` : name;
}
