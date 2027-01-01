// 買取LP（マスター：public/lp/kaitori/index.html）から、ジャンル別ページ・地域ページ・サイトマップ・robots.txt を生成する。
//   node --import tsx scripts/build-kaitori-lp.ts          … 生成して書き出す
//   node --import tsx scripts/build-kaitori-lp.ts --check  … 生成結果とファイルが一致するか確認だけ（npm run build の最初に実行）
//
// マスターの中の <!--G:名前--> … <!--/G:名前--> の部分を、ジャンルごとの中身に差し替える。
// 査定カード・申込フォーム・チャット・送信の仕組み（/api/valuation・/api/appraisal）はマスターのまま共通。
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { HAISHA_LP_PUBLISHED, KAITORI_GENRES, KAITORI_ORIGIN, LP_INDEXABLE, LP_PAGE_PATHS, PUBLISHED_GENRES } from '../lib/kaitori-genres';
import { COMMON_FAQS, GENRE_CONTENT, TOP_META, type GenreContent } from '../lib/kaitori-genres-content';
import { AREA_INDEX, KAITORI_AREAS } from '../lib/kaitori-areas';
import { AREA_CONTENT, AREA_INDEX_CONTENT, type AreaContent, type PlateRow } from '../lib/kaitori-areas-content';
import { kaitoriSitemapXml } from '../lib/kaitori-sitemap';
import LASTMOD, { type LastmodMap } from '../lib/kaitori-lastmod';
import { asyncStylesheet } from '../lib/async-css';
import { CAR_CATALOG } from '../lib/car-catalog';

/** かんたん査定の車種カタログ（lib/car-catalog.ts）を埋め込む */
const CATALOG_SCRIPT = `<script>window.BUYMO_CARS=${JSON.stringify(CAR_CATALOG).replace(/</g, '\\u003c')};</script>`;

const ROOT = path.resolve(__dirname, '..');
const LP_DIR = path.join(ROOT, 'public/lp/kaitori');
const MASTER = path.join(LP_DIR, 'index.html');
const LASTMOD_FILE = path.join(ROOT, 'lib/kaitori-lastmod.json');

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const stripTags = (s: string) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');
const CHECK = '<svg width="14" height="14"><use href="#i-check"/></svg>';

/** 1画面目の写真（LCP）：軽い AVIF を先に、対応しないブラウザには元の webp を出す（AVIF は scripts/kaitori-lp-images.mjs で作る） */
const PHOTO_SIZES = '(min-width:960px) 640px, 100vw';
const avifSet = (webp: string, width: number) => webp.replace(/\.webp$/, '-750.avif') + ' 750w, ' + webp.replace(/\.webp$/, '.avif') + ` ${width}w`;
const heroPicture = (src: string, [w, h]: [number, number], alt: string) =>
  `<picture><source type="image/avif" srcset="${avifSet(src, w)}" sizes="${PHOTO_SIZES}" /><img src="${src}" width="${w}" height="${h}" alt="${esc(alt)}" fetchpriority="high" /></picture>`;
const heroPreload = (src: string, width: number, media = '') =>
  `<link rel="preload" as="image" type="image/avif" imagesrcset="${avifSet(src, width)}" imagesizes="${PHOTO_SIZES}"${media ? ` media="${media}"` : ''} fetchpriority="high" />`;
const GENRE_HERO: [number, number] = [1280, 720];

/** <!--G:name--> … <!--/G:name--> を置き換える。keep=true なら目印を残す（マスター用）。 */
export function replaceBlock(html: string, name: string, body: string, keep = false): string {
  const re = new RegExp(`<!--G:${name}-->[\\s\\S]*?<!--/G:${name}-->`);
  if (!re.test(html)) throw new Error(`マスターに <!--G:${name}--> がありません`);
  return html.replace(re, () => (keep ? `<!--G:${name}-->\n${body}\n<!--/G:${name}-->` : body));
}

/** 廃車LPが未公開のあいだは、廃車LPへのリンクを文字だけにする */
function haishaLinks(html: string): string {
  return HAISHA_LP_PUBLISHED ? html : html
    .replace(/<a href="https:\/\/haisha\.buymo\.me"[^>]*>廃車買取<\/a>のページもご覧ください/g, '廃車買取についてもご相談ください')
    .replace(/<a href="https:\/\/haisha\.buymo\.me"[^>]*>([^<]*)<\/a>/g, '$1');
}

/** 本文の {{link:/slug|文字}} を、公開中のページならリンク、未公開なら文字にする（地域ページは /area/<slug>） */
function links(html: string): string {
  return haishaLinks(html).replace(/\{\{link:(\/[a-z/-]*)\|([^}]+)\}\}/g, (_, p: string, text: string) => {
    const slug = p.replace(/^\//, '');
    const ok = slug === '' || LP_PAGE_PATHS.includes(slug);
    return ok ? `<a href="${p}" data-lp="${p}">${text}</a>` : text;
  });
}

function head(o: { title: string; description: string; url: string; ogImage: string; preload: string; jsonld: unknown[] }): string {
  const robots = LP_INDEXABLE
    ? ''
    : '<!-- 検索に出さない（lib/kaitori-genres.ts の LP_INDEXABLE） -->\n<meta name="robots" content="noindex" />\n';
  return (
    robots +
    `<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}" />
<link rel="canonical" href="${o.url}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="BUYMO 車買取" />
<meta property="og:locale" content="ja_JP" />
<meta property="og:title" content="${esc(o.title)}" />
<meta property="og:description" content="${esc(o.description)}" />
<meta property="og:url" content="${o.url}" />
<meta property="og:image" content="${KAITORI_ORIGIN}${o.ogImage}" />
<meta name="twitter:card" content="summary_large_image" />
${o.preload}
` + o.jsonld.map((j) => `<script type="application/ld+json">${json(j)}</script>`).join('\n')
  );
}

const PROVIDER = {
  '@type': 'Organization',
  name: 'BUYMO（運営：合同会社アイズ）',
  url: 'https://buymo.me',
  telephone: '+81-50-1721-5674',
  address: { '@type': 'PostalAddress', postalCode: '979-0204', addressRegion: '福島県', addressLocality: 'いわき市', streetAddress: '四倉町細谷字大町1番', addressCountry: 'JP' },
};

/** サイト名（検索結果のサイト名表示に使われる）。トップページにだけ1つ置く */
export const WEBSITE_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${KAITORI_ORIGIN}/#website`,
  name: 'BUYMO 車買取',
  alternateName: 'BUYMO',
  url: `${KAITORI_ORIGIN}/`,
  inLanguage: 'ja',
  publisher: { '@type': 'Organization', name: PROVIDER.name, url: PROVIDER.url },
};

function serviceLd(name: string, description: string, url: string, areaServed: unknown = { '@type': 'Country', name: '日本' }) {
  return { '@context': 'https://schema.org', '@type': 'Service', name, serviceType: '自動車買取', description, url, areaServed, provider: PROVIDER };
}

/** 地域ページへのリンク。current は今見ている地域（一覧ページなら ''） */
function areaLinks(current: string | null): string {
  return `<div class="glinks areas">
        ${KAITORI_AREAS.map((a) => {
    const p = `/${AREA_INDEX.path}/${a.slug}`;
    return `<a class="glink" href="${p}" data-lp="${p}"${a.slug === current ? ' aria-current="page"' : ''}><b>${esc(a.label)}の車買取</b><small>${esc(a.short)}</small></a>`;
  }).join('\n        ')}
      </div>`;
}

/** ジャンル間リンク（公開中のジャンルだけ） */
function genreLinks(current: string | null): string {
  const cards = PUBLISHED_GENRES.map((g) => {
    const cur = g.slug === current ? ' aria-current="page"' : '';
    return `<a class="glink" href="/${g.slug}" data-lp="/${g.slug}"${cur}><b>${esc(g.label)}の買取</b><small>${esc(g.short)}</small></a>`;
  }).join('\n        ');
  const sub = [
    current ? '<a class="glink" href="/" data-lp="/"><b>すべての車の買取</b><small>車種を問わず、かんたん査定はこちら</small></a>' : '',
    current ? `<a class="glink" href="/${AREA_INDEX.path}" data-lp="/${AREA_INDEX.path}"><b>福島県の対応エリア</b><small>いわき・郡山・福島・会津・白河・相双</small></a>` : '',
    HAISHA_LP_PUBLISHED ? '<a class="glink" href="https://haisha.buymo.me" target="_blank" rel="noopener"><b>廃車買取</b><small>動かない車・車検切れ・事故車の引取り</small></a>' : '',
    '<a class="glink" href="https://buymo.me/store/iwaki" target="_blank" rel="noopener"><b>BUYMO 福島いわき本店</b><small>運営会社・店舗のご案内</small></a>',
  ].filter(Boolean).join('\n        ');
  return `<div class="glinks">
        ${cards}
      </div>
      <div class="glinks-sub">
        ${sub}
      </div>`;
}

function faqHtml(list: { q: string; a: string }[], openFirst = false): string {
  return list.map((f, i) => `<details${openFirst && i === 0 ? ' open' : ''}><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('\n        ');
}

/** ヘッダーのロゴ横の文字をページ名に替える */
function replaceLogo(h: string, name: string): string {
  const re = /<a class="logo" href="#top" aria-label="BUYMO 車買取 ページの先頭へ">(<img class="logo-img"[^>]*>)<span>車買取<\/span><\/a>/;
  if (!re.test(h)) throw new Error('マスターにロゴがありません');
  return h.replace(re, (_, img: string) => `<a class="logo long" href="#top" aria-label="BUYMO ${esc(name)} ページの先頭へ">${img}<span>${esc(name)}</span></a>`);
}

export function buildGenre(master: string, g: GenreContent): string {
  const meta = KAITORI_GENRES.find((m) => m.slug === g.slug)!;
  const url = `${KAITORI_ORIGIN}/${g.slug}`;
  const faqs = [...g.faqs, ...COMMON_FAQS];
  const jsonld = [
    serviceLd(`${meta.label}の買取`, g.description, url),
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'BUYMO 車買取', item: `${KAITORI_ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: `${meta.label}の買取`, item: url },
      ],
    },
    {
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: stripTags(f.a) } })),
    },
  ];
  let h = master;
  h = replaceBlock(h, 'head', head({ title: g.title, description: g.description, url, ogImage: g.ogImage, preload: heroPreload(g.heroImage, GENRE_HERO[0]), jsonld }));
  h = replaceLogo(h, `${meta.label}の買取`);
  // 実データがない（sample: true の）相場の目安・買取事例は、サンプルのまま出さずにセクションごと外す
  const showMarket = !g.market.sample;
  const showDeals = !g.deals.sample;
  h = replaceBlock(h, 'nav', [
    ['#satei', 'かんたん査定'], ['#points', '査定のポイント'], ...(showMarket ? [['#souba', '相場の目安']] : []), ...(showDeals ? [['#jirei', '買取事例']] : []),
    ['#guide', '高く売るために'], ['#flow', '売却までの流れ'], ['#faq', 'よくあるご質問'], ['#genres', 'ほかの車の買取'], ['#contact', 'お問い合わせ'],
  ].map(([href, t]) => `    <a href="${href}" data-nav>${t}</a>`).join('\n'));
  h = replaceBlock(h, 'fvtop', `  <section class="fv gfv">
    <div class="fv-grid">
      <div class="gfv-copy">
        <div class="gfv-text">
          <p class="gfv-kicker">${CHECK}${esc(g.kicker)}</p>
          <h1>${g.h1Html}</h1>
          <p class="gfv-lead">${esc(g.lead)}</p>
          <ul class="gfv-chips">${g.chips.map((c) => `<li>${CHECK}${esc(c)}</li>`).join('')}</ul>${g.fvHelp ? `
          <div class="gfv-help"><p>${esc(g.fvHelp)}</p><div class="btn-row"><a class="btn btn-tel" href="tel:+815017215674"><svg width="20" height="20"><use href="#i-tel"/></svg><span>050-1721-5674<small>電話で相談・24時間受付</small></span></a><a class="btn btn-line" href="https://lin.ee/XgqhlBu" target="_blank" rel="noopener"><svg width="22" height="22"><use href="#i-line"/></svg><span>LINEで写真を送る<small>状態を見てご案内します</small></span></a></div></div>` : ''}
        </div>
        <div class="gfv-photo">${heroPicture(g.heroImage, GENRE_HERO, g.heroAlt)}</div>
      </div>`);
  h = replaceBlock(h, 'cardtitle', `              <p class="satei-h1"><span class="satei-label"><svg width="15" height="15"><use href="#i-check"/></svg>かんたん査定</span>${g.cardTitleHtml}</p>`);
  if (g.cardNote) {
    const note = /(※ )表示される金額は、[^<]*/;
    if (!note.test(h)) throw new Error('マスターに査定カードの注意書きがありません');
    h = h.replace(note, (_, mark: string) => `${mark}${esc(g.cardNote!)}`);
  }

  const m = g.market;
  const table = `<div class="gtable-wrap"><table class="gtable">
        <caption>${esc(m.caption)}</caption>
        <thead><tr><th scope="col">車種<small>（単位：${esc(m.unit)}）</small></th>${m.cols.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>
          ${m.rows.map((r) => `<tr><th scope="row">${esc(r.name)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</th>${r.values.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('\n          ')}
        </tbody>
      </table></div>`;
  const deals = g.deals.items.map((d) => `<article class="gdeal">
          <span class="tag">${esc(d.tag)}</span>
          <h3 class="deal-name">${esc(d.name)}</h3>
          <div class="deal-spec">${d.spec.map((s) => `<span>${esc(s)}</span>`).join('')}</div>
          <div class="deal-price"><span>買取額</span><b>${esc(d.price)}<small>万円</small></b></div>
          <p class="point-line">${esc(d.point)}</p>
        </article>`).join('\n        ');

  h = replaceBlock(h, 'main', `  <!-- ${esc(meta.label)}の査定のポイント -->
  <section class="sec" id="points" data-reveal>
    <div class="wrap">
      <p class="kicker">POINT</p>
      <h2 class="h2">${esc(meta.label)}の査定で<br /><em>見るポイント</em></h2>
      <p class="lead">${esc(g.pointsLead)}</p>
      <div class="gpts">
        ${g.points.map((p) => `<div class="gpt"><i>${CHECK}</i><div><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></div></div>`).join('\n        ')}
      </div>
      <div class="sec-cta"><a class="btn btn-cta btn-arrow" href="#satei">${esc(meta.label)}の買取額を約1分でチェック</a></div>
    </div>
  </section>

${showMarket ? `  <!-- 相場の目安 -->
  <section class="sec soft" id="souba" data-reveal>
    <div class="wrap">
      <p class="kicker">PRICE</p>
      <h2 class="h2">${esc(meta.label)}の<br /><em>買取相場の目安</em></h2>
      <p class="lead">${esc(m.lead)}</p>
      ${table}
      <p class="g-note">あなたの車の目安は、ページ上の<a href="#satei">かんたん査定</a>で年式・走行距離・色・状態から計算できます。</p>
    </div>
  </section>

` : ''}${showDeals ? `  <!-- 買取事例 -->
  <section class="sec deep" id="jirei" data-reveal>
    <div class="wrap">
      <p class="kicker">CASE</p>
      <h2 class="h2">${esc(meta.label)}の<em>買取事例</em></h2>
      <div class="gdeals">
        ${deals}
      </div>
      <div class="sec-cta"><a class="btn btn-cta btn-arrow" href="#satei">あなたの${esc(meta.label)}も査定する</a></div>
    </div>
  </section>

` : ''}  <!-- 読みもの -->
  <section class="sec" id="guide" data-reveal>
    <div class="wrap">
      <p class="kicker">GUIDE</p>
      <h2 class="h2">${esc(g.article.title)}</h2>
      <div class="garticle">${links(g.article.html)}
      </div>
    </div>
  </section>`);

  h = replaceBlock(h, 'faq', `  <section class="sec soft" id="faq" data-reveal>
    <div class="wrap">
      <p class="kicker">FAQ</p>
      <h2 class="h2">${esc(meta.label)}の買取<br /><em>よくあるご質問</em></h2>
      <p class="lead">ほかにも気になることがあれば、チャット・お電話・LINEでお気軽にどうぞ。</p>
      <div class="faq">
        ${faqHtml(faqs, !!g.faqOpenFirst)}
      </div>
    </div>
  </section>`);
  h = replaceBlock(h, 'links', `  <section class="sec" id="genres" data-reveal>
    <div class="wrap">
      <p class="kicker">GENRE</p>
      <h2 class="h2">ほかの車の買取</h2>
      ${genreLinks(g.slug)}
      <nav class="gcrumb" aria-label="現在の場所" style="margin-top:18px"><ol><li><a href="/" data-lp="/">BUYMO 車買取</a></li><li aria-current="page">${esc(meta.label)}の買取</li></ol></nav>
    </div>
  </section>`);
  h = replaceBlock(h, 'finalh', `        <h2>${g.finalHtml}</h2>`);
  h = replaceBlock(h, 'ftnote', '');
  h = replaceBlock(h, 'config', `<script>window.LP_GENRE=${json({ slug: g.slug, label: meta.label, origin: g.origin, hideOrigin: !!g.hideOrigin, prefer: g.prefer ?? '', ...(g.preferModels ? { preferModels: g.preferModels } : {}) })};</script>`);
  h = replaceBlock(h, 'catalog', CATALOG_SCRIPT);
  // 見た目のテーマ：ジャンル専用のスタイルを head の最後に足し、body に印を付ける
  const T = path.join(ROOT, 'scripts/kaitori-lp-themes');
  const css = ['_base.css', ...(g.theme.overlay ? ['_overlay.css'] : []), `${g.slug}.css`].map((f) => fs.readFileSync(path.join(T, f), 'utf8')).join('\n');
  h = h.replace('<meta name="theme-color" content="#0A2C34" />', `<meta name="theme-color" content="${g.theme.color}" />`);
  h = h.replace('</head>', `${g.theme.font ? `${asyncStylesheet(g.theme.font)}\n` : ''}<style>\n${css}</style>\n</head>`);
  h = h.replace('<body>', `<body class="g g-${g.slug}${g.theme.overlay ? ' g-over' : ''}">`);
  if (/<!--\/?G:/.test(h)) throw new Error(`${g.slug}: 置き換えていない目印があります`);
  return h;
}

/** マスター自身の head（正規URL・OGP）とジャンル一覧を更新する */
export function buildMaster(master: string): string {
  let h = master;
  h = replaceBlock(h, 'head', head({
    title: TOP_META.title, description: TOP_META.description, url: `${KAITORI_ORIGIN}/`, ogImage: TOP_META.ogImage, 
    preload: `${heroPreload(TOP_META.heroImage, 1120, '(max-width:959px)')}\n${heroPreload(TOP_META.heroImagePc, 1200, '(min-width:960px)')}`,
    jsonld: [WEBSITE_LD, serviceLd('BUYMO 車買取', TOP_META.description, `${KAITORI_ORIGIN}/`)],
  }), true);
  h = replaceBlock(h, 'catalog', CATALOG_SCRIPT, true);
  h = replaceBlock(h, 'links', PUBLISHED_GENRES.length ? `  <section class="sec" id="genres" data-reveal>
    <div class="wrap">
      <p class="kicker">GENRE</p>
      <h2 class="h2">車のジャンル別に<em>見る</em></h2>
      <p class="lead">ジャンルごとの査定のポイント・高く売るためのコツ・よくあるご質問をまとめています。</p>
      ${genreLinks(null)}
    </div>
  </section>

  <section class="sec soft" id="area" data-reveal>
    <div class="wrap">
      <p class="kicker">AREA</p>
      <h2 class="h2">福島県の<em>対応エリア</em></h2>
      <p class="lead">本店はいわき市四倉町。地域ごとの車の見方・ナンバーの窓口・お引き取りの進め方をまとめています。</p>
      ${areaLinks(null)}
      <div class="glinks-sub">
        <a class="glink" href="/${AREA_INDEX.path}" data-lp="/${AREA_INDEX.path}"><b>福島県の対応エリア一覧</b><small>市町村ごとのナンバーと登録の窓口</small></a>
      </div>
    </div>
  </section>` : '', true);
  return h;
}

function platesTable(caption: string, rows: PlateRow[]): string {
  return `<div class="gtable-wrap"><table class="gtable plates">
        <caption>${esc(caption)}</caption>
        <thead><tr><th scope="col">市町村</th><th scope="col">ナンバー</th><th scope="col">登録の窓口</th></tr></thead>
        <tbody>
          ${rows.map((r) => `<tr><th scope="row">${esc(r.towns)}</th><td>${esc(r.plate)}</td><td>${esc(r.office)}</td></tr>`).join('\n          ')}
        </tbody>
      </table></div>`;
}

/** 地域ページ（c あり）と、対応エリアの一覧ページ（c が null） */
export function buildArea(master: string, c: AreaContent | null): string {
  const meta = c ? KAITORI_AREAS.find((a) => a.slug === c.slug)! : null;
  const v = c ?? AREA_INDEX_CONTENT;
  const label = meta?.label ?? AREA_INDEX.label;
  const page = c ? `${AREA_INDEX.path}/${c.slug}` : AREA_INDEX.path;
  const url = `${KAITORI_ORIGIN}/${page}`;
  // 共通の質問は2つだけ。地域ごとの質問を主にする
  const faqs = [...v.faqs, COMMON_FAQS[0], COMMON_FAQS[2]];
  const crumbs = [
    { name: 'BUYMO 車買取', path: '/' },
    { name: '福島県の対応エリア', path: `/${AREA_INDEX.path}` },
    ...(c ? [{ name: `${label}の車買取`, path: `/${page}` }] : []),
  ];
  const areaServed = c
    ? c.towns.map((name) => ({ '@type': 'City', name, containedInPlace: { '@type': 'State', name: '福島県' } }))
    : { '@type': 'State', name: '福島県' };
  let h = replaceBlock(master, 'head', head({
    title: v.title, description: v.description, url, ogImage: v.ogImage, preload: heroPreload(v.heroImage, v.heroSize[0]),
    jsonld: [
      serviceLd(`${label}の車買取`, v.description, url, areaServed),
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: `${KAITORI_ORIGIN}${x.path}` })) },
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: stripTags(f.a) } })) },
    ],
  }));
  h = replaceLogo(h, `${label}の車買取`);
  h = replaceBlock(h, 'nav', [
    ['#satei', 'かんたん査定'], ['#towns', c?.towns.length === 1 ? '対応する地区' : '対応する市町村'], ...(c ? [['#points', '査定のポイント']] : []), ['#guide', c ? '地域ごとの売り方' : '出張・お引き取り'],
    ['#flow', '売却までの流れ'], ['#faq', 'よくあるご質問'], ['#area', c ? 'ほかの地域' : '地域を選ぶ'], ['#contact', 'お問い合わせ'],
  ].map(([href, t]) => `    <a href="${href}" data-nav>${t}</a>`).join('\n'));
  h = replaceBlock(h, 'fvtop', `  <section class="fv gfv">
    <div class="fv-grid">
      <div class="gfv-copy">
        <div class="gfv-text">
          <p class="gfv-kicker">${CHECK}${esc(v.kicker)}</p>
          <h1>${v.h1Html}</h1>
          <p class="gfv-lead">${esc(v.lead)}</p>
          <ul class="gfv-chips">${v.chips.map((x) => `<li>${CHECK}${esc(x)}</li>`).join('')}</ul>
        </div>
        <div class="gfv-photo">${heroPicture(v.heroImage, v.heroSize, v.heroAlt)}</div>
      </div>`);
  h = replaceBlock(h, 'cardtitle', `              <p class="satei-h1"><span class="satei-label"><svg width="15" height="15"><use href="#i-check"/></svg>かんたん査定</span>${v.cardTitleHtml}</p>`);

  const areaSection = (title: string, lead: string) => `  <section class="sec${c ? '' : ' soft'}" id="area" data-reveal>
    <div class="wrap">
      <p class="kicker">AREA</p>
      <h2 class="h2">${title}</h2>${lead ? `
      <p class="lead">${esc(lead)}</p>` : ''}
      ${areaLinks(c?.slug ?? '')}`;
  const towns = c ? `  <!-- 対応する市町村とナンバー -->
  <section class="sec" id="towns" data-reveal>
    <div class="wrap">
      <p class="kicker">AREA</p>
      <h2 class="h2">${esc(label)}の<em>対応する${c.towns.length > 1 ? '市町村' : '地区'}</em></h2>
      <p class="lead">${esc(c.townsLead)}</p>
      ${platesTable(c.platesNote, c.plates)}
    </div>
  </section>

  <!-- 査定のポイント -->
  <section class="sec soft" id="points" data-reveal>
    <div class="wrap">
      <p class="kicker">POINT</p>
      <h2 class="h2">${c.pointsTitleHtml}</h2>
      <p class="lead">${esc(c.pointsLead)}</p>
      <div class="gpts">
        ${c.points.map((p) => `<div class="gpt"><i>${CHECK}</i><div><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></div></div>`).join('\n        ')}
      </div>
      <div class="sec-cta"><a class="btn btn-cta btn-arrow" href="#satei">買取額の目安を約1分でチェック</a></div>
    </div>
  </section>` : `${areaSection('地域を<em>選ぶ</em>', '地域によって、車の傷み方もナンバーの窓口も違います。お住まいの地域のページをご覧ください。')}
    </div>
  </section>

  <!-- 市町村とナンバー（全地域） -->
  <section class="sec" id="towns" data-reveal>
    <div class="wrap">
      <p class="kicker">TOWNS</p>
      <h2 class="h2">市町村ごとの<br /><em>ナンバーと窓口</em></h2>
      <p class="lead">福島県の普通車には、福島・会津・郡山・白河・いわきの5つのナンバーがあります。名義変更などの手続きは当社で代行します。</p>
      ${KAITORI_AREAS.map((a) => `<h3 class="area-sub">${esc(a.label)}</h3>
      ${platesTable(`${a.label}の普通車の区分`, AREA_CONTENT[a.slug].plates)}`).join('\n      ')}
    </div>
  </section>`;
  h = replaceBlock(h, 'main', `${towns}

  <!-- 読みもの -->
  <section class="sec" id="guide" data-reveal>
    <div class="wrap">
      <p class="kicker">GUIDE</p>
      <h2 class="h2">${esc(v.article.title)}</h2>
      <div class="garticle">${links(v.article.html)}
      </div>
    </div>
  </section>`);
  h = replaceBlock(h, 'faq', `  <section class="sec soft" id="faq" data-reveal>
    <div class="wrap">
      <p class="kicker">FAQ</p>
      <h2 class="h2">${esc(label)}の車買取<br /><em>よくあるご質問</em></h2>
      <div class="faq">
        ${faqHtml(faqs)}
      </div>
    </div>
  </section>`);
  const related = (c?.genres ?? ['jiko', 'shaken-gire', 'keitora']).map((slug) => {
    const g = PUBLISHED_GENRES.find((x) => x.slug === slug);
    if (!g) throw new Error(`${page}: 公開していないジャンル ${slug}`);
    return `<a class="glink" href="/${g.slug}" data-lp="/${g.slug}"><b>${esc(g.label)}の買取</b><small>${esc(g.short)}</small></a>`;
  });
  const sub = `<div class="glinks-sub">
        ${[
    ...related,
    '<a class="glink" href="/" data-lp="/"><b>すべての車の買取</b><small>車種を問わず、かんたん査定はこちら</small></a>',
    c ? `<a class="glink" href="/${AREA_INDEX.path}" data-lp="/${AREA_INDEX.path}"><b>福島県の対応エリア一覧</b><small>市町村ごとのナンバーと登録の窓口</small></a>` : '',
    '<a class="glink" href="https://buymo.me/store/iwaki" target="_blank" rel="noopener"><b>BUYMO 福島いわき本店</b><small>所在地・営業時間・店舗のご案内</small></a>',
  ].filter(Boolean).join('\n        ')}
      </div>
      <nav class="gcrumb" aria-label="現在の場所" style="margin-top:18px"><ol>${crumbs.map((x, i) => (i === crumbs.length - 1 ? `<li aria-current="page">${esc(x.name)}</li>` : `<li><a href="${x.path}" data-lp="${x.path}">${esc(x.name)}</a></li>`)).join('')}</ol></nav>
    </div>
  </section>`;
  h = replaceBlock(h, 'links', c ? `${areaSection('福島県の<em>ほかの地域</em>', '')}
      <h3 class="area-sub">${esc(label)}からのご相談に関わりの深いページ</h3>
      ${sub}` : `  <section class="sec" id="genres" data-reveal>
    <div class="wrap">
      <h2 class="h2">車の状態・種類から<em>見る</em></h2>
      ${sub}`);
  h = replaceBlock(h, 'finalh', `        <h2>${v.finalHtml}</h2>`);
  h = replaceBlock(h, 'ftnote', '');
  h = replaceBlock(h, 'config', `<script>window.LP_GENRE=${json({ slug: page, label })};</script>`);
  h = replaceBlock(h, 'catalog', CATALOG_SCRIPT);
  const css = ['_base.css', 'area.css'].map((f) => fs.readFileSync(path.join(ROOT, 'scripts/kaitori-lp-themes', f), 'utf8')).join('\n');
  h = h.replace('</head>', `<style>\n${css}</style>\n</head>`);
  h = h.replace('<body>', '<body class="g g-area">');
  if (/<!--\/?G:/.test(h)) throw new Error(`${page}: 置き換えていない目印があります`);
  return h;
}

/**
 * サイトマップの更新日：お客さまに見える文面（タイトル・説明文・本文）が変わったページだけ、生成した日に自動で更新する。
 * ページどうしのリンク一覧（#genres・#area）は、ほかのページを足しただけで変わるので比べない。
 */
export function contentHash(html: string): string {
  const pick = (re: RegExp) => html.match(re)?.[1] ?? '';
  const main = pick(/<main[^>]*>([\s\S]*)<\/main>/).replace(/<section class="[^"]*" id="(?:genres|area)"[\s\S]*?<\/section>/g, '');
  const text = [pick(/<title>([^<]*)/), pick(/<meta name="description" content="([^"]*)/), stripTags(main.replace(/<!--[\s\S]*?-->/g, ''))].join('\n');
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

const todayJst = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

const ROBOTS = `User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${KAITORI_ORIGIN}/sitemap.xml
`;

/** 生成するファイルの一覧（パス → 中身） */
export function buildAll(master: string): Record<string, string> {
  const out: Record<string, string> = {};
  const lastmod: LastmodMap = {};
  const add = (page: string, html: string) => {
    out[path.join(LP_DIR, page, 'index.html')] = html;
    const hash = contentHash(html);
    lastmod[page] = LASTMOD[page]?.hash === hash ? LASTMOD[page] : { hash, date: todayJst() };
  };
  const top = buildMaster(master);
  add('', top);
  for (const g of PUBLISHED_GENRES) {
    const c = GENRE_CONTENT[g.slug];
    if (!c) throw new Error(`${g.slug}: lib/kaitori-genres-content.ts に中身がありません`);
    add(g.slug, buildGenre(top, c));
  }
  add(AREA_INDEX.path, buildArea(top, null));
  for (const a of KAITORI_AREAS) {
    const c = AREA_CONTENT[a.slug];
    if (!c) throw new Error(`${a.slug}: lib/kaitori-areas-content.ts に中身がありません`);
    add(`${AREA_INDEX.path}/${a.slug}`, buildArea(top, c));
  }
  out[LASTMOD_FILE] = `${JSON.stringify(lastmod, null, 2)}\n`;
  out[path.join(LP_DIR, 'sitemap.xml')] = kaitoriSitemapXml([], lastmod);
  out[path.join(LP_DIR, 'robots.txt')] = ROBOTS;
  return out;
}

if (require.main === module) {
  const files = buildAll(fs.readFileSync(MASTER, 'utf8'));
  const check = process.argv.includes('--check');
  let stale = 0;
  for (const [file, body] of Object.entries(files)) {
    const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (cur === body) continue;
    stale++;
    if (check) console.error(`古いままです：${path.relative(ROOT, file)}`);
    else { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, body); console.log(`書き出し：${path.relative(ROOT, file)}`); }
  }
  if (check && stale) { console.error('npm run build:kaitori-lp で再生成してください'); process.exit(1); }
  if (!stale) console.log('変更なし');
}
