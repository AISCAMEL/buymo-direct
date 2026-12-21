// 出品フォーム・検索で使うメーカー/車種の選択肢（副作用なし）。
// 一覧の正は lib/car-catalog.ts。いまの値（以前の一覧で登録した「輸入車」など）は一覧になくても必ず含める。
import { MAKERS } from '@/lib/constants';
import { modelChoices } from '@/lib/car-catalog';
import { CATALOG_MAKERS } from '@/lib/vehicle-catalog';

const OTHER = 'その他';

function withCurrent(list: string[], current?: string | null): string[] {
  const c = (current ?? '').trim();
  return c && !list.includes(c) ? [c, ...list] : list;
}

/** 出品フォームのメーカー。 */
export function formMakers(current?: string | null): string[] {
  return withCurrent(CATALOG_MAKERS, current);
}

/** 出品フォームの車種（「その他」は自由入力で受けるので出さない。いまの値が「その他」なら残す）。 */
export function formModels(maker: string, current?: string | null, extra: readonly string[] = []): string[] {
  return maker ? withCurrent(modelChoices(maker, [...(MAKERS[maker] ?? []), ...extra]), current) : [];
}

/** 検索のメーカー。以前の一覧だけにある「輸入車」で登録された車も探せるように含める。 */
export function searchMakers(current?: string | null): string[] {
  const legacy = Object.keys(MAKERS).filter((m) => !CATALOG_MAKERS.includes(m));
  return withCurrent([...CATALOG_MAKERS.filter((m) => m !== OTHER), ...legacy, OTHER], current);
}

/** 検索の車種。以前「その他」で登録された車も探せるように最後に残す。 */
export function searchModels(maker: string, current?: string | null): string[] {
  if (!maker) return [];
  return withCurrent([...modelChoices(maker, MAKERS[maker] ?? []), OTHER], current);
}
