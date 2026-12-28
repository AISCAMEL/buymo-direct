// 買取LPの1画面目の画像（LCP）とロゴの軽い版を作る。元画像を差し替えたら実行する。
//   node scripts/kaitori-lp-images.mjs
// 元の *.webp（AVIF に対応しないブラウザ用にそのまま使う）の隣に、
//   <名前>.avif（元の幅）と <名前>-750.avif（スマホ用の幅750px）を書き出す。
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IMG = path.join(ROOT, 'public/lp/kaitori/img');
const AVIF = { quality: 52, effort: 6 };

const heroes = ['hero-sp.webp', 'hero-pc.webp', ...(await readdir(path.join(IMG, 'genre'))).filter((f) => f.endsWith('-hero.webp')).map((f) => `genre/${f}`)];
await Promise.all(heroes.map(async (f) => {
  const src = path.join(IMG, f);
  const base = src.replace(/\.webp$/, '');
  await sharp(src).avif(AVIF).toFile(`${base}.avif`);
  await sharp(src).resize({ width: 750 }).avif(AVIF).toFile(`${base}-750.avif`);
}));
// ロゴ：元は 1089×559 の PNG（99KB）。表示は高さ34pxなので、3倍の画面でもぼやけない高さ120pxにする
await sharp(path.join(ROOT, 'public/brand/buymo-logo.png')).resize({ height: 120 }).webp({ quality: 90, alphaQuality: 100 }).toFile(path.join(IMG, 'logo.webp'));
