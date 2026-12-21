// CSV一括出品の読み取り・確認・重複判定（副作用なし）。保存は app/dashboard/listings/import/actions.ts。
import { PREFECTURES } from '@/lib/constants';

/** 1回に取り込める台数 */
export const IMPORT_MAX = 100;

export type ImportRow = {
  title: string; maker: string; model: string; year: number; mileage_km: number; price: number; prefecture: string;
  body_type: string | null; transmission: string | null; fuel: string | null; color: string | null;
  repair_history: boolean; description: string | null;
};

/** CSVを行と列に分ける（引用符の中のカンマ・改行・"" に対応。空行は捨てる）。 */
export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cur = '', inQ = false;
  const endRow = () => {
    row.push(cur.trim());
    if (row.some((c) => c !== '')) rows.push(row);
    row = []; cur = '';
  };
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"') {
      if (inQ && s[i + 1] === '"') { cur += '"'; i++; } else inQ = !inQ;
    } else if (ch === ',' && !inQ) { row.push(cur.trim()); cur = ''; }
    else if ((ch === '\n' || ch === '\r') && !inQ) { if (ch === '\r' && s[i + 1] === '\n') i++; endRow(); }
    else cur += ch;
  }
  endRow();
  return rows;
}

const toNum = (v: string) => (v ? Number(v.replace(/[,¥￥円]/g, '')) : NaN);

/** 1行を出品の内容にする。足りないときは error を返す。 */
export function toImportRow(header: string[], cols: string[]): { row: ImportRow } | { error: string } {
  const get = (label: string) => {
    const i = header.findIndex((h) => h.includes(label));
    return i >= 0 ? (cols[i] ?? '').trim() : '';
  };
  const row: ImportRow = {
    title: get('タイトル'), maker: get('メーカー'), model: get('モデル'),
    year: toNum(get('年式')), mileage_km: toNum(get('走行距離')) || 0, price: toNum(get('価格')), prefecture: get('都道府県'),
    body_type: get('ボディタイプ') || null, transmission: get('ミッション') || null, fuel: get('燃料') || null, color: get('カラー') || null,
    repair_history: get('修復歴') === '1', description: get('説明') || null,
  };
  const bad: string[] = [];
  if (!row.title) bad.push('タイトル');
  if (!row.maker) bad.push('メーカー');
  if (!row.model) bad.push('モデル');
  if (!Number.isInteger(row.year) || row.year < 1960 || row.year > new Date().getFullYear() + 1) bad.push('年式');
  if (!Number.isInteger(row.mileage_km) || row.mileage_km < 0) bad.push('走行距離');
  if (!Number.isInteger(row.price) || row.price < 1) bad.push('価格');
  if (!PREFECTURES.includes(row.prefecture)) bad.push('都道府県');
  return bad.length ? { error: `次の項目を確認してください：${bad.join('・')}` } : { row };
}

/** 同じ車かどうかの目印。取り込んだあとに変えやすい価格・説明は含めない。 */
export function importKey(r: Pick<ImportRow, 'title' | 'maker' | 'model' | 'year' | 'mileage_km' | 'prefecture'>): string {
  return [r.title, r.maker, r.model, r.year, r.mileage_km, r.prefecture].map((v) => String(v).normalize('NFKC').replace(/\s+/g, '')).join('|');
}
