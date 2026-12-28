// 買取LP（kaitori.buymo.me）の地域ページの一覧。URL・地域名だけをここに置く（中身は lib/kaitori-areas-content.ts）。
// ルーティング（next.config.ts）・サイトマップ・申込API・ページ生成スクリプトが共通で使う。
//
// 対象は福島県内だけ。根拠：本店ページ（app/store/iwaki）の「いわき市全域と福島県内に対応しています」。
// 出張・引き取りの対応を確認できていない県外の地域ページは作らない。
export type KaitoriAreaMeta = {
  /** URL（kaitori.buymo.me/area/<slug>） */
  slug: string;
  /** 地域名（申込の備考・リンクに使う） */
  label: string;
  /** リンクカードの一言 */
  short: string;
};

/** 地域ページの一覧（kaitori.buymo.me/area） */
export const AREA_INDEX = { path: 'area', label: '福島県' } as const;

export const KAITORI_AREAS: KaitoriAreaMeta[] = [
  { slug: 'iwaki', label: 'いわき市', short: '平・小名浜・勿来・常磐・四倉など（本店の地元）' },
  { slug: 'koriyama', label: '郡山・県中', short: '郡山市・須賀川市・田村市・石川郡など' },
  { slug: 'fukushima-shi', label: '福島市・県北', short: '福島市・伊達市・二本松市・本宮市など' },
  { slug: 'aizu', label: '会津・南会津', short: '会津若松市・喜多方市・南会津町など' },
  { slug: 'shirakawa', label: '白河・県南', short: '白河市・西郷村・矢吹町・棚倉町など' },
  { slug: 'soso', label: '相馬・双葉', short: '南相馬市・相馬市・双葉郡など' },
];

/** 地域ページのパス（先頭の / なし）。一覧も含む */
export const AREA_PATHS: string[] = [AREA_INDEX.path, ...KAITORI_AREAS.map((a) => `${AREA_INDEX.path}/${a.slug}`)];

/** 申込APIなどで受け取ったページ名（area/iwaki など）を地域名に。知らない値は null。 */
export function areaLabel(page: unknown): string | null {
  if (page === AREA_INDEX.path) return AREA_INDEX.label;
  return KAITORI_AREAS.find((a) => `${AREA_INDEX.path}/${a.slug}` === page)?.label ?? null;
}
