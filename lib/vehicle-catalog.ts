// 車種カタログ（メーカー→車名）の旧インターフェース。
// 車名データの正は lib/car-catalog.ts（CAR_CATALOG）の1か所だけ。ここはそれをメーカー名→車名の形に並べ直して渡すだけで、
// 独自のリストは持たない（新しい車種は lib/car-catalog.ts に足す）。
// 使っているところ：トップの査定フォーム・詳細査定フォーム・出品フォーム・管理画面のメーカー絞り込み・/api/models。
// DB(vehicle_models)・実際の出品から学習した車名は、/api/models がこの後ろに足す。
// 各メーカーの末尾の「その他」は候補表示時に除外される（自由入力用）。
import { CAR_CATALOG, OTHER_MAKER } from '@/lib/car-catalog';

export const VEHICLE_CATALOG: Record<string, string[]> = {
  ...Object.fromEntries(CAR_CATALOG.map((mk) => [mk.n, [...mk.m.map((r) => r[0]), 'その他']])),
  [OTHER_MAKER]: ['その他'],
};

/** メーカー名の一覧（国産→輸入、人気の順。最後が「その他」）。 */
export const CATALOG_MAKERS = Object.keys(VEHICLE_CATALOG);
