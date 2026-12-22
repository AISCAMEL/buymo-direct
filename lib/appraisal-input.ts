// 査定まわり（/api/valuation・/api/appraisal）の入力の検証と整形。
// 公開の入口なので、値の範囲・長さ・形式をここでそろえる（ページ側の検証とは別に、サーバーで必ず確かめる）。

export const CONDITIONS = ['excellent', 'good', 'fair'] as const;
export type Condition = (typeof CONDITIONS)[number];

/** 状態の言葉（管理画面・社内通知で同じ言葉にする） */
export const CONDITION_LABEL: Record<string, string> = { excellent: '優良', good: '良好', fair: '普通（多少の傷・使用感あり）', poor: '難あり' };

export const MIN_YEAR = 1950;
export const MAX_MILEAGE_KM = 2_000_000;

export type VehicleInput = { maker: string; model: string | null; year: number; mileageKm: number; condition: Condition };
export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

/** 前後の空白を除き、最大長で切る。空なら null */
export function clip(v: unknown, max: number): string | null {
  const s = String(v ?? '').trim();
  return s ? s.slice(0, max) : null;
}

/** 手入力の数字を読む（全角・「,」・km・年・万 を許す）。空なら null、読めなければ NaN */
export function looseNumber(v: unknown): number | null {
  const s = String(v ?? '').normalize('NFKC').replace(/[\s,、]/g, '').replace(/(km|キロ(メートル)?|年(式)?)$/i, '');
  if (!s) return null;
  const m = s.match(/^(\d+(?:\.\d+)?)(万)?$/);
  return m ? Math.round(Number(m[1]) * (m[2] ? 10_000 : 1)) : NaN;
}

/** 車両の基本情報（メーカー・車名・年式・走行距離・状態） */
export function checkVehicle(body: { maker?: unknown; model?: unknown; year?: unknown; mileageKm?: unknown; condition?: unknown }, now = new Date()): Checked<VehicleInput> {
  const maker = clip(body.maker, 40);
  const year = Number(body.year);
  const mileageKm = Number(body.mileageKm);
  const maxYear = now.getFullYear() + 1;
  if (!maker) return { ok: false, error: 'メーカーを選んでください' };
  if (!Number.isInteger(year) || year < MIN_YEAR || year > maxYear) return { ok: false, error: '年式を確認してください' };
  if (!Number.isFinite(mileageKm) || mileageKm < 0 || mileageKm > MAX_MILEAGE_KM) return { ok: false, error: '走行距離を確認してください' };
  const c = String(body.condition ?? 'good');
  const condition: Condition = (CONDITIONS as readonly string[]).includes(c) ? (c as Condition) : 'good';
  return { ok: true, value: { maker, model: clip(body.model, 80), year, mileageKm: Math.round(mileageKm), condition } };
}

/** 電話番号：全角は半角にし、数字が 9〜15 桁あるか（+81・ハイフン・括弧・空白は許す） */
export function checkPhone(v: unknown): string | null {
  const s = String(v ?? '').trim()
    .replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0))
    .replace(/[ー－―]/g, '-');
  if (!s || s.length > 30) return null;
  if (!/^[0-9+\-() ]+$/.test(s)) return null;
  const digits = s.replace(/[^0-9]/g, '').length;
  return digits >= 9 && digits <= 15 ? s : null;
}

export function checkEmail(v: unknown): string | null | false {
  const s = String(v ?? '').trim();
  if (!s) return null;
  return s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : false;
}

/** 査定の写真として受け付ける URL：自社の保存先（/api/appraisal/upload が返す場所）だけ */
export function appraisalPhotoPrefix(supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL): string | null {
  const base = String(supabaseUrl ?? '').replace(/\/$/, '');
  return base ? `${base}/storage/v1/object/public/listing-images/appraisals/` : null;
}

/** 写真の上限（申込画面と受付で同じ数にする。カーメル連携の上限とも同じ） */
export const MAX_APPRAISAL_PHOTOS = 20;

export function checkPhotos(v: unknown, prefix = appraisalPhotoPrefix()): { url: string; caption: string | null }[] {
  if (!Array.isArray(v) || !prefix) return [];
  return v
    .filter((p): p is { url: string; caption?: unknown } => !!p && typeof p === 'object' && typeof (p as { url?: unknown }).url === 'string')
    .filter((p) => p.url.startsWith(prefix) && p.url.length <= 500 && !p.url.includes('..'))
    .slice(0, MAX_APPRAISAL_PHOTOS)
    .map((p) => ({ url: p.url, caption: clip(p.caption, 40) }));
}

/** 写真診断などの自由な項目：キー30個まで・値は文字列200字まで */
export function checkDiagnosis(v: unknown): Record<string, string> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>).slice(0, 30)) {
    const key = clip(k, 40);
    if (key && (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean')) out[key] = String(val).slice(0, 200);
  }
  return out;
}

export const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
