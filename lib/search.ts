import { PRICE_RANGES, YEAR_RANGES, MILEAGE_RANGES } from '@/lib/constants';

/** 保存できる検索条件（lib/listingQuery.ts の applyListingFilters が読むキー＋並び順）。 */
export const SEARCH_KEYS = [
  'q', 'maker', 'model', 'body', 'pref', 'prefs', 'seller', 'color', 'drivetrain', 'warranty', 'shaken', 'norepair',
  'price', 'price_min', 'price_max', 'year', 'year_min', 'year_max', 'mileage', 'km_max', 'fuel', 'transmission', 'sort',
] as const;

/** 検索条件のキーだけを取り出す（空の値・ページ番号・表示形式などは落とす）。 */
export function pickSearchParams(params: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of SEARCH_KEYS) {
    const v = params[k];
    if (v) out[k] = String(v);
  }
  return out;
}

const man = (v: string) => (Number(v) / 10000).toLocaleString('ja-JP');
function range(min: string | undefined, max: string | undefined, fmt: (v: string) => string, unit: string): string | null {
  if (!min && !max) return null;
  return `${min ? fmt(min) + unit : ''}〜${max ? fmt(max) + unit : ''}`;
}

const SORT_LABEL: Record<string, string> = {
  new: '新着順',
  price_asc: '価格が安い順',
  price_desc: '価格が高い順',
  mileage_asc: '走行が少ない順',
  year_desc: '年式が新しい順',
};

/** 保存検索の人間可読サマリ。 */
export function describeSearch(params: Record<string, string>): string {
  const parts: string[] = [];
  if (params.q) parts.push(`「${params.q}」`);
  if (params.maker) parts.push(params.maker);
  if (params.model) parts.push(params.model);
  if (params.body) parts.push(params.body);
  if (params.prefs) parts.push(params.prefs.split(',').filter(Boolean).join('・'));
  else if (params.pref) parts.push(params.pref);
  const year = range(params.year_min, params.year_max, (v) => v, '年');
  const km = range(undefined, params.km_max, man, '万km');
  const price = range(params.price_min, params.price_max, man, '万円');
  if (year) parts.push(year);
  else if (params.year) {
    const r = YEAR_RANGES[Number(params.year)];
    if (r) parts.push(r.label);
  }
  if (km) parts.push(km);
  else if (params.mileage) {
    const r = MILEAGE_RANGES[Number(params.mileage)];
    if (r) parts.push(r.label);
  }
  if (price) parts.push(price);
  else if (params.price) {
    const r = PRICE_RANGES[Number(params.price)];
    if (r) parts.push(r.label);
  }
  if (params.fuel) parts.push(params.fuel.replace(/,/g, '・'));
  if (params.transmission) parts.push(params.transmission.replace(/,/g, '・'));
  if (params.drivetrain) parts.push(params.drivetrain);
  if (params.color) parts.push(params.color);
  if (params.norepair === '1') parts.push('修復歴なし');
  if (params.shaken === '1') parts.push('車検残あり');
  if (params.warranty === '1') parts.push('保証つき');
  if (params.seller === 'dealer') parts.push('加盟店の車');
  else if (params.seller === 'user') parts.push('個人の車');
  if (params.sort && params.sort !== 'new' && SORT_LABEL[params.sort]) parts.push(SORT_LABEL[params.sort]);
  return parts.length ? parts.join(' / ') : 'すべての車両';
}

/** params から /listings 用クエリ文字列を生成。 */
export function searchHref(params: Record<string, string>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v) sp.set(k, String(v));
  });
  const qs = sp.toString();
  return qs ? `/listings?${qs}` : '/listings';
}
