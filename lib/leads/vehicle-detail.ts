// 申込の詳細画面の「車両詳細」：元の受付データ（査定依頼・廃車）や受付時の記録から、入力された全項目を画面用に並べる。
// 副作用なし（読み取りは画面側）。値がない項目は null にし、画面で「未入力」と出す。
import { diagnosisLabel, DIAGNOSIS_QUESTIONS, sellTimingLabel } from '@/lib/appraisal-diagnosis';
import { DISP_CLASSES, MISSING_LABELS, OWNER_LABELS, RUN_LABELS, WEIGHT_CLASSES } from '@/lib/haisha';
import type { Job, Lead } from './types';

export type DetailRow = { label: string; value: string | null };
export type DetailPhoto = { url: string; caption: string | null };
export type VehicleDetail = {
  key: string;
  entry: string;
  at: string;
  rows: DetailRow[];
  /** 写真（null＝この入口には写真の欄がない） */
  photos: DetailPhoto[] | null;
  /** 元のデータを扱う画面 */
  link: { href: string; label: string } | null;
  /** 画面に出す注意（記録が見つからない等） */
  note: string | null;
};
export type DbRow = Record<string, unknown>;

const text = (v: unknown): string | null => {
  const s = v === null || v === undefined ? '' : String(v).trim();
  return s && s !== '(未指定)' && s !== '—' ? s : null;
};
const num = (v: unknown, unit: string): string | null => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) ? `${Number(v).toLocaleString('ja-JP')}${unit}` : null);
const year = (v: unknown): string | null => (Number(v) > 0 ? `${Number(v)}年` : null);
const range = (lo: unknown, hi: unknown): string | null => {
  const [a, b] = [num(lo, '円'), num(hi, '円')];
  return a || b ? `${a ?? ''}〜${b ?? ''}` : null;
};
/** http(s) の写真だけ（保存値をそのままリンクにしない） */
const photosOf = (v: unknown): DetailPhoto[] => (Array.isArray(v) ? v : [])
  .map((p) => (typeof p === 'string' ? { url: p, caption: null } : { url: String((p as DetailPhoto | null)?.url ?? ''), caption: text((p as DetailPhoto | null)?.caption) }))
  .filter((p) => /^https?:\/\//.test(p.url));

const COND: Record<string, string> = { excellent: '極上', good: '良好', fair: '普通', poor: '難あり' };
const LP_LABEL: Record<string, string> = { lp_mileage: '走行距離（選んだ範囲）', lp_page: '申込ページのジャンル' };

export function appraisalRows(r: DbRow): DetailRow[] {
  const diag = (r.diagnosis && typeof r.diagnosis === 'object' && !Array.isArray(r.diagnosis) ? r.diagnosis : {}) as Record<string, unknown>;
  const known = new Set(DIAGNOSIS_QUESTIONS.map((q) => q.key));
  // 「はい」のときだけチェックする欄。チェックがないものは「いいえ」と決めつけない
  const check = (v: unknown, yes: string) => (v === true ? yes : null);
  return [
    { label: 'メーカー', value: text(r.maker) },
    { label: '車種', value: text(r.model) },
    { label: 'グレード', value: text(r.grade) },
    { label: '年式', value: year(r.year) },
    { label: '走行距離', value: num(r.mileage_km, 'km') },
    { label: '色', value: text(r.color) },
    { label: '車検満了', value: text(r.shaken_until) },
    { label: '状態', value: text(diag.lp_condition) ?? COND[String(r.condition ?? '')] ?? text(r.condition) },
    { label: '修復歴', value: [text(diag.lp_repair), text(r.repair_detail)].filter(Boolean).join('／') || null },
    { label: '型式', value: text(r.type_code) },
    { label: '車台番号', value: text(r.vin) },
    { label: 'ミッション', value: text(r.transmission) },
    { label: '燃料', value: text(r.fuel) },
    { label: 'ボディタイプ', value: text(r.body_type) },
    { label: '装備', value: text(r.equipment) },
    { label: 'ワンオーナー', value: check(r.one_owner, 'はい') },
    { label: '記録簿', value: check(r.has_records, 'あり') },
    { label: '禁煙車', value: check(r.non_smoking, 'はい') },
    ...DIAGNOSIS_QUESTIONS.map((q) => { const v = text(diag[q.key]); return { label: q.q, value: v ? diagnosisLabel(q.key, v)?.label ?? v : null }; }),
    ...Object.entries(diag).filter(([k]) => !known.has(k) && k !== 'lp_condition' && k !== 'lp_repair').map(([k, v]) => ({ label: LP_LABEL[k] ?? k, value: text(v) })),
    { label: '地域', value: text(r.prefecture) },
    { label: '売却の時期', value: sellTimingLabel(text(r.sell_timing)) ?? text(r.sell_timing) },
    { label: '希望額', value: '申込フォームに欄がありません（備考をご確認ください）' },
    { label: '申込時の概算（AI）', value: range(r.ai_price_low, r.ai_price_high) },
    { label: '希望の連絡方法', value: text(r.preferred_contact) },
    { label: '備考', value: text(r.notes) },
  ];
}

export function haishaRows(r: DbRow): DetailRow[] {
  const missing = Array.isArray(r.missing) ? r.missing.map(String) : [];
  const labels = MISSING_LABELS as Record<string, string>;
  const pick = (m: Record<string, string>, v: unknown) => (text(v) ? m[String(v)] ?? text(v) : null);
  const at = (xs: readonly string[], v: unknown) => (v === null || v === undefined ? null : xs[Number(v)] ?? null);
  return [
    { label: 'メーカー', value: text(r.maker) },
    { label: '車種', value: text(r.model) },
    { label: '年式', value: year(r.year) },
    { label: '走行距離', value: text(r.mileage) },
    { label: '色', value: text(r.color) },
    { label: 'ボディタイプ', value: text(r.body) },
    { label: '車検の残り', value: Number(r.shaken_months) > 0 ? `${Number(r.shaken_months)}か月` : r.shaken_months === 0 ? 'なし（0か月）' : null },
    { label: '状態', value: pick(RUN_LABELS as Record<string, string>, r.run_state) },
    { label: '修復歴', value: r.repaired === true ? 'あり' : r.repaired === false ? 'なし' : null },
    { label: '鍵', value: pick({ ok: 'あり', nokey: 'なし' }, r.key_state) },
    { label: '欠品・不足', value: missing.length ? missing.map((m) => labels[m] ?? m).join('・') : null },
    { label: '排気量', value: at(DISP_CLASSES, r.disp_idx) },
    { label: '車両重量', value: at(WEIGHT_CLASSES, r.weight_idx) },
    { label: '名義', value: pick(OWNER_LABELS as Record<string, string>, r.owner_type) },
    { label: '抹消の種類', value: pick({ eikyu: '永久抹消', ichiji: '一時抹消' }, r.matsu_type) },
    { label: '地域', value: [text(r.pref), text(r.side)].filter(Boolean).join(' ') || null },
    { label: '希望額', value: '申込フォームに欄がありません（備考をご確認ください）' },
    { label: '申込時の提示額（概算）', value: num(r.offer_price, '円') },
    { label: '還付金（概算）', value: num(r.refund_total, '円') },
    { label: '引取りの希望日', value: text(r.preferred_date) },
    { label: '備考', value: text(r.notes) },
  ];
}

/** 受付時に残した社内向けの記録（「項目：内容」の行）から。元のデータが無い入口（おまかせ出品など）で使う */
export function snapshotRows(lines: string[], notes: string | null, expected: string[] = []): DetailRow[] {
  const rows = lines.map((l) => { const i = l.indexOf('：'); return i > 0 ? { label: l.slice(0, i), value: text(l.slice(i + 1)) } : { label: '内容', value: text(l) }; });
  for (const label of expected) if (!rows.some((r) => r.label === label)) rows.push({ label, value: null });
  if (notes) rows.push({ label: '備考', value: text(notes) });
  return rows;
}

const OMAKASE_FIELDS = ['お車', '走行距離', '地域', '売りたい時期', 'ご希望', '車の状態など'];
/** 元のデータの表（appraisal_buyback の id は査定依頼の id） */
export const sourceTable = (table: string): 'appraisal_requests' | 'haisha_requests' | null =>
  table === 'appraisal_requests' || table === 'appraisal_buyback' ? 'appraisal_requests' : table === 'haisha_requests' ? 'haisha_requests' : null;

/** 詳細画面が読む元データの id（表ごと） */
export function sourceIds(refs: Lead['refs']): Record<'appraisal_requests' | 'haisha_requests', string[]> {
  const out = { appraisal_requests: [] as string[], haisha_requests: [] as string[] };
  for (const r of refs) { const t = sourceTable(r.table); if (t && r.id && !out[t].includes(r.id)) out[t].push(r.id); }
  return out;
}

/** 受付ごとの車両詳細（新しい受付が先）。failed：元データを読み込めなかった表 */
export function vehicleDetails(lead: Pick<Lead, 'refs'>, jobs: Pick<Job, 'payload'>[], rows: Map<string, DbRow>, failed: Set<string> = new Set()): VehicleDetail[] {
  type Snap = { lines?: string[]; internalNotes?: string | null; photos?: string[] };
  // 受付 n 回目の記録（社内通知の仕事に n と内容が残っている）
  const snaps = new Map<number, Snap>();
  for (const j of jobs) {
    const p = j.payload as { n?: number; i?: Snap } | null;
    if (p?.i && !snaps.has(p.n ?? 1)) snaps.set(p.n ?? 1, p.i);
  }
  const seen = new Set<string>();
  const out: VehicleDetail[] = [];
  lead.refs.filter((r) => r.table !== 'board').forEach((ref, i) => {
    const table = sourceTable(ref.table);
    const key = `${table ?? ref.table}:${ref.id ?? i}`;
    if (seen.has(key)) return;
    seen.add(key);
    const row = table && ref.id ? rows.get(`${table}:${ref.id}`) : undefined;
    const base = { key, entry: ref.source, at: ref.at };
    if (row && table) {
      out.push(table === 'appraisal_requests'
        ? { ...base, rows: appraisalRows(row), photos: photosOf(row.photos), link: { href: `/admin/seller-journeys/${ref.id}`, label: '査定の提示へ' }, note: null }
        : { ...base, rows: haishaRows(row), photos: null, link: { href: '/admin/haisha', label: '廃車買取の一覧へ' }, note: null });
      return;
    }
    const s = snaps.get(i + 1);
    const trouble = !table ? null : failed.has(table) ? '元の申込データを読み込めませんでした。時間をおいて開き直してください。' : '元の申込データが見つかりません。';
    out.push({
      ...base,
      rows: s ? snapshotRows(s.lines ?? [], s.internalNotes ?? null, ref.source.startsWith('おまかせ出品') ? OMAKASE_FIELDS : []) : [],
      photos: s?.photos?.length ? photosOf(s.photos) : null,
      link: null,
      note: [trouble, s ? (trouble ? '受付時の記録を表示しています。' : null) : '受付時の入力内容がこのサイトに残っていません。案件ボードをご確認ください。'].filter(Boolean).join('') || null,
    });
  });
  return out.reverse();
}
