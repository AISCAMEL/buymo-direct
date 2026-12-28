import data from './kaitori-lastmod.json';

/** ページのパス（トップは ''）→ 文面のハッシュと更新日。npm run build:kaitori-lp が書き出すので、手で直さない */
export type LastmodMap = Record<string, { hash: string; date: string }>;

const LASTMOD: LastmodMap = data;
export default LASTMOD;
