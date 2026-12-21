// 日時入力欄（<input type="datetime-local">）と保存用の日時（UTCのISO）の変換。
// 入力欄の値には時差が付かず、サーバーは UTC で動くため、そのまま new Date() すると9時間ずれる。
// 画面の表示（formatDateTime）と同じ日本時間として扱う。副作用なし。

const LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

/** 入力欄の値を日本時間として ISO にする。時差つきの値はそのまま解釈。読めなければ null。 */
export function jstInputToIso(v: string | null | undefined): string | null {
  const s = (v ?? '').trim();
  if (!s) return null;
  const d = new Date(LOCAL.test(s) ? `${s}+09:00` : s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** 保存済みの日時を、入力欄に入れる日本時間の "YYYY-MM-DDTHH:mm" にする。 */
export function isoToJstInput(v: string | number | Date | null | undefined): string {
  if (v == null || v === '') return '';
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? '' : new Date(t + 9 * 60 * 60 * 1000).toISOString().slice(0, 16);
}
