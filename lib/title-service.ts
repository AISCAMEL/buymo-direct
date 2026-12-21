// 名義変更代行の区分と金額（シミュレーション・ローン申込・エスクロー取引で共通）。
//
// 決定内容（2026-12-21・本人決定）
// - エスクロー決済を選んだ取引では、名義変更代行は外せない必須項目（買い手負担）。金額は従来のまま。
//     普通車：遠方前提の「遠隔（出張封印・行政書士の手続き込み）」69,800円を標準
//             近隣（同一地方）で出張封印が不要な場合は「通常」49,800円（lib/title-region.ts の地域判定どおり）
//     軽自動車：39,800円（軽自動車は封印がないため区分は1つ）
// - エスクローを使わない取引では必須ではない（任意で付けられる）。
// - 車庫証明はお客様が取得して本部へ送付するのが基本。できない方だけ車庫証明代行（18,000円）を任意で追加。
// クライアント/サーバー両方から import できるよう、副作用なしのプレーンな定義のみ。
import { TITLE_OPTIONS } from '@/lib/constants';
import { PRICING_DEFAULTS, type PricingConfig } from '@/lib/pricing-config';
import type { TitleDistance } from '@/lib/title-region';

/** remote＝普通車・遠隔（封印込み）／standard＝普通車・近隣（封印不要）／kei＝軽自動車 */
export type TitleService = 'remote' | 'standard' | 'kei';

/** 車体タイプの文字列から軽自動車か判定（既存の判定と同じ「軽」を含むか）。 */
export function isKeiBody(bodyType?: string | null): boolean {
  return !!bodyType && bodyType.includes('軽');
}

/** 区分ごとの金額（円・税込）。普通車・遠隔は TITLE_OPTIONS.remote、通常・軽は料金設定の値。 */
export function titleServiceFee(s: TitleService, cfg: PricingConfig = PRICING_DEFAULTS): number {
  if (s === 'kei') return cfg.transferKei;
  if (s === 'standard') return cfg.transferNormal;
  return TITLE_OPTIONS.remote.fee;
}

/** 区分の表示名 */
export function titleServiceLabel(s: TitleService): string {
  if (s === 'kei') return '名義変更代行（軽自動車）';
  if (s === 'standard') return '名義変更代行（普通車・近隣で封印不要）';
  return '名義変更代行（普通車・遠隔：出張封印・行政書士込み）';
}

/**
 * 既定の区分：軽自動車は kei。普通車は地域判定が「近距離」のときだけ standard、
 * 遠距離・判定不能（地域が分からない）は遠方前提で remote。
 */
export function defaultTitleService(isKei: boolean, distance: TitleDistance = 'unknown'): TitleService {
  if (isKei) return 'kei';
  return distance === 'near' ? 'standard' : 'remote';
}

/** 選べる区分（軽は1つだけ。普通車は遠隔／近隣） */
export function titleServiceChoices(isKei: boolean): TitleService[] {
  return isKei ? ['kei'] : ['remote', 'standard'];
}

/** エスクロー取引の title_option（DB の列挙型 self/standard/remote）への対応。軽は standard として記録し金額で区別。 */
export function titleOptionOf(s: TitleService): 'standard' | 'remote' {
  return s === 'remote' ? 'remote' : 'standard';
}

/** エスクロー利用時は名義変更代行が必須（外せない）。 */
export function isTitleServiceRequired(useEscrow: boolean): boolean {
  return !!useEscrow;
}
