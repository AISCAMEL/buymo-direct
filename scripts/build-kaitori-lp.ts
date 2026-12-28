// 買取LP（マスター：public/lp/kaitori/index.html）から、ジャンル別ページを生成する。
//   node --import tsx scripts/build-kaitori-lp.ts          … 生成して書き出す
//   node --import tsx scripts/build-kaitori-lp.ts --check  … 生成結果とファイルが一致するか確認だけ（テスト用）
//
// マスターの中の <!--G:名前--> … <!--/G:名前--> の部分を、ジャンルごとの中身に差し替える。
// 査定カード・申込フォーム・チャット・送信の仕組み（/api/valuation・/api/appraisal）はマスターのまま共通。
import fs from 'node:fs';
import path from 'node:path';
import { HAISHA_LP_PUBLISHED, KAITORI_GENRES, KAITORI_ORIGIN, LP_INDEXABLE, PUBLISHED_GENRES } from '../lib/kaitori-genres';
import { COMMON_FAQS, GENRE_CONTENT, TOP_META, type GenreContent } from '../lib/kaitori-genres-content';
import { CAR_CATALOG } from '../lib/car-catalog';

/** かんたん査定の車種カタログ（lib/car-catalog.ts）を埋め込む */
const CATALOG_SCRIPT = `<script>window.BUYMO_CARS=${JSON.stringify(CAR_CATALOG).replace(/</g, '\\u003c')};</script>`;

const ROOT = path.resolve(__dirname, '..');
const LP_DIR = path.join(ROOT, 'public/lp/kaitori');
const MASTER = path.join(LP_DIR, 'index.html');

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const stripTags = (s: string) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');
const CHECK = '<svg width="14" height="14"><use href="#i-check"/></svg>';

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

/** 本文の {{link:/slug|文字}} を、公開中のページならリンク、未公開なら文字にする */
function links(html: string): string {
  return haishaLinks(html).replace(/\{\{link:(\/[a-z-]*)\|([^}]+)\}\}/g, (_, p: string, text: string) => {
    const slug = p.replace(/^\//, '');
    const ok = slug === '' || PUBLISHED_GENRES.some((g) => g.slug === slug);
    return ok ? `<a href="${p}" data-lp="${p}">${text}</a>` : text;
  });
}

function head(o: { title: string; description: string; url: string; ogImage: string; preload: string; preloadPc?: string; jsonld: unknown[] }): string {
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
${o.preloadPc
    ? `<link rel="preload" as="image" href="${o.preload}" media="(max-width:959px)" />\n<link rel="preload" as="image" href="${o.preloadPc}" media="(min-width:960px)" />`
    : `<link rel="preload" as="image" href="${o.preload}" />`}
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

function serviceLd(name: string, description: string, url: string) {
  return { '@context': 'https://schema.org', '@type': 'Service', name, serviceType: '自動車買取', description, url, areaServed: { '@type': 'Country', name: '日本' }, provider: PROVIDER };
}

/** ジャンル間リンク（公開中のジャンルだけ） */
function genreLinks(current: string | null): string {
  const cards = PUBLISHED_GENRES.map((g) => {
    const cur = g.slug === current ? ' aria-current="page"' : '';
    return `<a class="glink" href="/${g.slug}" data-lp="/${g.slug}"${cur}><b>${esc(g.label)}の買取</b><small>${esc(g.short)}</small></a>`;
  }).join('\n        ');
  const sub = [
    current ? '<a class="glink" href="/" data-lp="/"><b>すべての車の買取</b><small>車種を問わず、かんたん査定はこちら</small></a>' : '',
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
  h = replaceBlock(h, 'head', head({ title: g.title, description: g.description, url, ogImage: g.ogImage, preload: g.heroImage, jsonld }));
  h = h.replace('<a class="logo" href="#top" aria-label="BUYMO 車買取 ページの先頭へ"><img class="logo-img" src="/brand/buymo-logo.png" alt="BUYMO" width="1089" height="559" /><span>車買取</span></a>',
    `<a class="logo long" href="#top" aria-label="BUYMO ${esc(meta.label)}の買取 ページの先頭へ"><img class="logo-img" src="/brand/buymo-logo.png" alt="BUYMO" width="1089" height="559" /><span>${esc(meta.label)}の買取</span></a>`);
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
        <div class="gfv-photo"><img src="${g.heroImage}" width="1280" height="720" alt="${esc(g.heroAlt)}" fetchpriority="high" /></div>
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
      <div class="sec-cta"><a class="btn btn-cta btn-arrow" href="#satei">${esc(meta.label)}の買取額を1分でチェック</a></div>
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
  h = h.replace('</head>', `${g.theme.font ? `<link rel="stylesheet" href="${g.theme.font}" />\n` : ''}<style>\n${css}</style>\n</head>`);
  h = h.replace('<body>', `<body class="g g-${g.slug}${g.theme.overlay ? ' g-over' : ''}">`);
  if (/<!--\/?G:/.test(h)) throw new Error(`${g.slug}: 置き換えていない目印があります`);
  return h;
}

/** マスター自身の head（正規URL・OGP）とジャンル一覧を更新する */
export function buildMaster(master: string): string {
  let h = master;
  h = replaceBlock(h, 'head', head({
    title: TOP_META.title, description: TOP_META.description, url: `${KAITORI_ORIGIN}/`, ogImage: TOP_META.ogImage, preload: TOP_META.heroImage, preloadPc: TOP_META.heroImagePc,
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
  </section>` : '', true);
  return h;
}

function sitemap(): string {
  const urls = [
    { loc: `${KAITORI_ORIGIN}/`, lastmod: TOP_META.updated },
    ...PUBLISHED_GENRES.map((g) => ({ loc: `${KAITORI_ORIGIN}/${g.slug}`, lastmod: GENRE_CONTENT[g.slug].updated })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod}</lastmod></url>`).join('\n')}
</urlset>
`;
}

const ROBOTS = `User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${KAITORI_ORIGIN}/sitemap.xml
`;

/** 生成するファイルの一覧（パス → 中身） */
export function buildAll(master: string): Record<string, string> {
  const out: Record<string, string> = {};
  const top = buildMaster(master);
  out[MASTER] = top;
  for (const g of PUBLISHED_GENRES) {
    const c = GENRE_CONTENT[g.slug];
    if (!c) throw new Error(`${g.slug}: lib/kaitori-genres-content.ts に中身がありません`);
    out[path.join(LP_DIR, g.slug, 'index.html')] = buildGenre(top, c);
  }
  out[path.join(LP_DIR, 'sitemap.xml')] = sitemap();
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
