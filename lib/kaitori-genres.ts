// 買取LP（kaitori.buymo.me）のジャンル別ページの一覧。
// URL・ジャンル名・公開状態だけをここに置き、ページの中身は lib/kaitori-genres-content.ts に置く。
// ルーティング（next.config.ts）・申込API（ジャンル名の表示）・ページ生成スクリプトが共通で使う。
import { AREA_PATHS, areaLabel } from './kaitori-areas';

/** 買取LPのドメイン（正規URLの基準） */
export const KAITORI_ORIGIN = 'https://kaitori.buymo.me';

/**
 * 検索エンジンに載せるか。2026-12-10 本番公開にあわせて true（サンプルの事例・声・キャンペーン・コラム・相場表は外して公開）。
 */
export const LP_INDEXABLE = true;

/**
 * 廃車買取LP（haisha.buymo.me）を公開しているか。未公開のあいだは、買取LPから廃車LPへのリンクを出さない（文字だけにする）。
 * 2026-12-11 公開。
 */
export const HAISHA_LP_PUBLISHED = true;

export type KaitoriGenreMeta = {
  /** URLのパス（kaitori.buymo.me/<slug>） */
  slug: string;
  /** ジャンル名（申込の備考・案件ボード・リンクに使う） */
  label: string;
  /** リンクカードの一言 */
  short: string;
  /** ページを生成・公開するか（未公開のジャンルはリンクも出さない） */
  published: boolean;
};

export const KAITORI_GENRES: KaitoriGenreMeta[] = [
  { slug: 'kei', label: '軽自動車', short: 'N-BOX・タント・スペーシアなど', published: true },
  { slug: 'keitora', label: '軽トラ', short: 'ハイゼット・キャリイ・サンバーなど', published: true },
  { slug: 'hiace', label: 'ハイエース・商用バン', short: 'キャラバン・プロボックス・タウンエースなど', published: true },
  { slug: 'truck', label: 'トラック・商用車', short: 'エルフ・キャンター・デュトロなど', published: true },
  { slug: 'minivan', label: 'ミニバン', short: 'アルファード・セレナ・ステップワゴンなど', published: true },
  { slug: 'suv', label: 'SUV', short: 'ハリアー・CX-5・ランドクルーザーなど', published: true },
  { slug: 'import', label: '輸入車', short: 'ベンツ・BMW・アウディ・MINIなど', published: true },
  { slug: 'jiko', label: '事故車・不動車', short: '修復歴あり・動かない車も', published: true },
  { slug: 'shaken-gire', label: '車検切れ', short: '車検が切れた車も引き取りに伺います', published: true },
  { slug: 'tasoukou', label: '多走行車', short: '10万km・20万kmを超えた車も', published: true },
  { slug: 'loan-chu', label: 'ローン中の車', short: '残っていても、所有者がローン会社でも', published: true },
  { slug: 'kyusha', label: '旧車・絶版車', short: 'スカイライン・フェアレディZ・シルビアなど', published: true },
];

export const PUBLISHED_GENRES = KAITORI_GENRES.filter((g) => g.published);

/**
 * 買取LPの検索に載せるページ（トップを除く・先頭の / なし）。
 * ここにあるものが、表示（next.config.ts）・サイトマップ・buymo.me/lp/kaitori/… からの転送にそのまま使われる。
 * ジャンルや地域を追加すれば自動で載るので、サイトマップを手で直す必要はない。
 */
export const LP_PAGE_PATHS: string[] = [...PUBLISHED_GENRES.map((g) => g.slug), ...AREA_PATHS];

/** 申込APIなどで受け取ったページ名をジャンル名・地域名に。知らない値は null。 */
export function genreLabel(slug: unknown): string | null {
  if (typeof slug !== 'string') return null;
  return KAITORI_GENRES.find((g) => g.slug === slug)?.label ?? areaLabel(slug);
}
