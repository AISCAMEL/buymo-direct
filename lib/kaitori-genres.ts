// 買取LP（kaitori.buymo.me）のジャンル別ページの一覧。
// URL・ジャンル名・公開状態だけをここに置き、ページの中身は lib/kaitori-genres-content.ts に置く。
// ルーティング（next.config.ts）・申込API（ジャンル名の表示）・ページ生成スクリプトが共通で使う。

/** 買取LPのドメイン（正規URLの基準） */
export const KAITORI_ORIGIN = 'https://kaitori.buymo.me';

/**
 * 検索エンジンに載せるか。相場・事例が表示サンプルのあいだは false（noindex）。
 * 公開（本番・実データ差し替え）時に true にして `npm run build:kaitori-lp` で再生成する。
 */
export const LP_INDEXABLE = false;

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
  { slug: 'minivan', label: 'ミニバン', short: 'アルファード・セレナ・ステップワゴンなど', published: false },
  { slug: 'suv', label: 'SUV', short: 'ハリアー・CX-5・ランドクルーザーなど', published: false },
  { slug: 'import', label: '輸入車', short: 'ベンツ・BMW・アウディ・MINIなど', published: false },
  { slug: 'jiko', label: '事故車・不動車', short: '修復歴あり・動かない車も', published: false },
  { slug: 'shaken-gire', label: '車検切れ', short: '車検が切れた車も引き取りに伺います', published: false },
  { slug: 'tasoukou', label: '多走行車', short: '10万km・20万kmを超えた車も', published: false },
];

export const PUBLISHED_GENRES = KAITORI_GENRES.filter((g) => g.published);

/** 申込APIなどで受け取ったページ名（slug）をジャンル名に。知らない値は null。 */
export function genreLabel(slug: unknown): string | null {
  if (typeof slug !== 'string') return null;
  return KAITORI_GENRES.find((g) => g.slug === slug)?.label ?? null;
}
