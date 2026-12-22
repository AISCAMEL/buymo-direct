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

/** 連絡先の入力エラー（どの申込フォームでも同じ文面にする） */
export const PHONE_ERROR = '電話番号の桁数や数字をご確認ください。日本国内で使用中の番号を入力してください。';
export const EMAIL_ERROR = 'メールアドレスの形式をご確認ください。example.com などのテスト用アドレスは使用できません。';
export const EMAIL_DOMAIN_ERROR = 'このメールアドレスのドメインではメールを受信できません。別のメールアドレスを入力してください。';

/** 電話番号：全角は半角にし、数字が 9〜15 桁あるか（+81・ハイフン・括弧・空白は許す） */
export function checkPhone(v: unknown): string | null {
  const s = String(v ?? '').trim()
    .normalize('NFKC')
    .replace(/[ー－―]/g, '-');
  if (!s || s.length > 30) return null;
  if (!/^(?:\+81|0)[0-9\-() ]+$/.test(s)) return null;
  let digits = s.replace(/[^0-9]/g, '');
  if (s.startsWith('+81')) digits = `0${digits.slice(2)}`;
  if (!/^0\d{9,10}$/.test(digits)) return null;
  if (/(\d)\1{3,}/.test(digits) || /0123456|1234567|2345678|3456789|9876543|8765432|7654321|6543210/.test(digits)) return null;
  return s;
}

const RESERVED_EMAIL_DOMAINS = new Set([
  'example.com', 'example.net', 'example.org', 'example.edu', 'test.com', 'invalid', 'localhost',
]);
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  '10minutemail.com', 'guerrillamail.com', 'mailinator.com', 'maildrop.cc',
  'tempmail.com', 'tempmailo.com', 'yopmail.com', 'getnada.com',
  'trashmail.com', 'dispostable.com', 'sharklasers.com', 'fakeinbox.com',
]);

export function checkEmail(v: unknown): string | null | false {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return null;
  if (s.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(s)) return false;
  const local = s.slice(0, s.lastIndexOf('@'));
  const domain = s.slice(s.lastIndexOf('@') + 1);
  if (local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..') || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return false;
  const labels = domain.split('.');
  if (labels.length < 2 || labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return false;
  if (!/^[a-z]{2,63}$/.test(labels[labels.length - 1])) return false;
  if (RESERVED_EMAIL_DOMAINS.has(domain) || /^example\.[a-z0-9-]+$/.test(domain) || domain.endsWith('.example') || /\.(?:test|invalid|localhost)$/.test(domain) ||
      [...RESERVED_EMAIL_DOMAINS].some((reserved) => domain.endsWith(`.${reserved}`))) return false;
  if ([...DISPOSABLE_EMAIL_DOMAINS].some((d) => domain === d || domain.endsWith(`.${d}`))) return false;
  return s;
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
