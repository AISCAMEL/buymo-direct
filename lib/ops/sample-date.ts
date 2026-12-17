// 見本の日付は、曜日を手で書かずに年月日から計算する（曜日の食い違いを防ぐ）。表示は年を含める。
export const WEEKDAY = '日月火水木金土';

/** 'YYYY-MM-DD' → '2026年12月19日（土）'（タイムゾーンに左右されない） */
export function jpDay(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) throw new Error(`日付の形式が違います: ${ymd}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) throw new Error(`存在しない日付です: ${ymd}`);
  return `${y}年${mo}月${d}日（${WEEKDAY[dt.getUTCDay()]}）`;
}

/** ISO日時 → 日本時間で '2026年12月19日（土）14:00'（サーバーのタイムゾーンに左右されない） */
export function jpDateTime(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return iso;
  const j = new Date(t + 9 * 3600_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${j.getUTCFullYear()}年${j.getUTCMonth() + 1}月${j.getUTCDate()}日（${WEEKDAY[j.getUTCDay()]}）${p(j.getUTCHours())}:${p(j.getUTCMinutes())}`;
}
