// 金額の入力をそろえて扱う（画面とサーバーの両方で使う）。
// 1円単位で入力でき、カンマ・円記号・全角数字が混ざっていても数値にする。弾くときは理由が分かる文言を返す。

/** 上限（DBの整数型に収まる額） */
export const YEN_MAX = 999_999_999;

export type YenRule = { min?: number; max?: number; required?: boolean; unit?: string; noun?: string; grouping?: boolean };
export type YenCheck = { ok: true; value: number | null } | { ok: false; reason: 'empty' | 'format' | 'decimal' | 'min' | 'max'; message: string };

export const comma = (n: number): string => n.toLocaleString('ja-JP');

/** 全角・カンマ・円記号・空白を取りのぞく（「1,397,590円」「￥１，３９７，５９０」→「1397590」） */
export function normalizeYen(raw: unknown): string {
  return String(raw ?? '').normalize('NFKC').replace(/[,、¥\\円\s]/g, '').replace(/^[−‐–—ー]/, '-');
}

/** 金額を確かめる。空欄は value: null（required のときだけエラー）。 */
export function checkYen(raw: unknown, { min = 0, max = YEN_MAX, required = false, unit = '円', noun = '金額', grouping = true }: YenRule = {}): YenCheck {
  const num = grouping ? comma : String;
  const s = normalizeYen(raw);
  if (s === '') return required ? { ok: false, reason: 'empty', message: `${noun}を入力してください` } : { ok: true, value: null };
  if (!/^-?\d+(\.\d*)?$/.test(s)) return { ok: false, reason: 'format', message: `${noun}は数字だけで入力してください（例：${{ 円: '1,397,590', 年: '2014', km: '50,000' }[unit] ?? '400'}）` };
  const n = Number(s);
  if (!Number.isInteger(n)) return { ok: false, reason: 'decimal', message: `小数は使えません。1${unit}単位で入力してください` };
  if (n < min) return { ok: false, reason: 'min', message: `${num(min)}${min === 0 ? '' : unit}以上の${noun}を入力してください` };
  if (n > max) return { ok: false, reason: 'max', message: `上限は${num(max)}${unit}です。${num(max)}${unit}以下で入力してください` };
  return { ok: true, value: n === 0 ? 0 : n };
}

/** サーバー側の受け取り用。正しい金額なら数値、空欄・不正な値は null。 */
export function yenOf(raw: unknown, rule: YenRule = {}): number | null {
  const r = checkYen(raw, rule);
  return r.ok ? r.value : null;
}

/** 入力欄の表示用。数字として読めるときだけカンマを付け、読めないものは打ったまま残す。 */
export function formatYenInput(raw: unknown): string {
  const s = normalizeYen(raw);
  if (/^-?\d+$/.test(s) && s.length <= 16) return comma(Number(s));
  return String(raw ?? '');
}
