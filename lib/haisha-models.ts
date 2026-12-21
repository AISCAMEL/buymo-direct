// 廃車ページ（/haisha）の車名候補。車種カタログ（lib/car-catalog.ts：査定ページ・チャット査定と共通）をそのまま使う。
// メーカーの選択肢は廃車ページの既存の値（申込データ・案件ボードの値と互換）を変えない。
import { CAR_CATALOG, OTHER_MAKER, modelChoices } from '@/lib/car-catalog';

/** 廃車ページのメーカー選択肢（申込データに保存される値。変更しないこと） */
export const HAISHA_MAKERS = ['トヨタ', '日産', 'ホンダ', 'スズキ', 'ダイハツ', 'マツダ', 'スバル', '三菱', '輸入車', 'その他'] as const;

/** 車名一覧で「その他（自由入力）」を表す値 */
export const FREE_MODEL = '__free__';

export type HaishaModelGroup = { label?: string; options: string[] };

/**
 * メーカーの車名候補（人気の順）。
 * - 国産メーカー：カタログのそのメーカーの車名
 * - 輸入車：カタログの輸入メーカーごとに「メーカー名 車名」（例：メルセデス・ベンツ Cクラス）
 * - その他・カタログにないメーカー：候補なし（自由入力）
 */
export function haishaModelGroups(maker: string): HaishaModelGroup[] {
  if (!maker || maker === OTHER_MAKER) return [];
  if (maker === '輸入車') {
    return CAR_CATALOG.filter((m) => m.o === 'i')
      .map((m) => ({ label: m.n, options: modelChoices(m.n).map((x) => `${m.n} ${x}`) }))
      .filter((g) => g.options.length > 0);
  }
  const options = modelChoices(maker);
  return options.length ? [{ options }] : [];
}
