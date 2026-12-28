// 買取コラムのページ（kaitori.buymo.me/column・/column/<slug>）の HTML。
// 買取LPと同じ見た目の独立したページ（サイト共通のヘッダーは付けない）。正規URLは kaitori.buymo.me。
import { KAITORI_ORIGIN, PUBLISHED_GENRES } from '@/lib/kaitori-genres';
import { asyncStylesheet } from '@/lib/async-css';
import type { Draft, KaitoriColumnPayload } from '@/lib/marketing/drafts';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');
const ymd = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'long', day: 'numeric' }) : '');

const CSS = `
:root{--teal:#0F766E;--teal-d:#0B5E57;--deep:#0A2C34;--ink:#16323a;--ink-2:#3d565d;--muted:#61777e;--line:#dde7ea;--bg-tint:#eef6f5;--gold:#F5B82E}
*{box-sizing:border-box}body{margin:0;font-family:"Noto Sans JP",system-ui,sans-serif;color:var(--ink);background:#fff;line-height:1.85}
a{color:var(--teal-d)}.wrap{max-width:760px;margin:0 auto;padding:0 16px}
.hd{position:sticky;top:0;z-index:5;background:#fff;border-bottom:1px solid var(--line)}
.hd .wrap{display:flex;align-items:center;justify-content:space-between;height:56px}
.logo{text-decoration:none;color:var(--deep);font-weight:900;font-size:18px;display:inline-flex;align-items:center}.logo img{height:30px;width:auto;display:block}.logo span{font-size:12px;margin-left:6px;color:var(--teal)}
.tel{text-decoration:none;font-weight:900;color:var(--deep);font-size:15px;white-space:nowrap}.tel small{display:block;font-size:10px;color:var(--muted);font-weight:700;text-align:right}
.crumb{font-size:12px;color:var(--muted);margin:16px 0 0}.crumb a{color:var(--muted)}
h1{font-size:26px;line-height:1.45;margin:10px 0 6px;text-wrap:balance}.date{font-size:12px;color:var(--muted)}
article h2{font-size:20px;margin:34px 0 10px;padding-left:12px;border-left:5px solid var(--teal)}article h3{font-size:17px;margin:24px 0 8px}
article p{margin:12px 0}article table{border-collapse:collapse;width:100%;font-size:14px;margin:14px 0;display:block;overflow-x:auto}
article th,article td{border:1px solid var(--line);padding:8px 10px;text-align:left}article th{background:var(--bg-tint)}
.answer{background:var(--bg-tint);border-radius:14px;padding:14px 16px;margin:18px 0;font-weight:700}
.faq{margin:30px 0}.faq details{border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:8px 0}.faq summary{font-weight:700;cursor:pointer}
.cta{background:var(--deep);color:#fff;border-radius:18px;padding:22px 18px;margin:34px 0;text-align:center}
.cta b{display:block;font-size:19px;margin-bottom:6px}.cta p{margin:0 0 14px;color:#cfe3e1;font-size:14px}
.btn{display:inline-block;padding:13px 22px;border-radius:12px;font-weight:900;text-decoration:none;margin:4px}
.btn-cta{background:var(--gold);color:var(--deep)}.btn-line{background:#06C755;color:#fff}.btn-tel{background:#fff;color:var(--deep)}
.glinks{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px;margin:12px 0 30px}
.glinks a{border:1px solid var(--line);border-radius:12px;padding:10px 12px;text-decoration:none;color:var(--ink);font-weight:700;font-size:14px}
.list a{display:block;border-bottom:1px solid var(--line);padding:14px 0;text-decoration:none;color:var(--ink)}.list b{display:block;font-size:17px}.list small{color:var(--muted)}
.ft{background:#f5f8f9;color:var(--muted);font-size:12px;padding:22px 0;margin-top:40px}.ft a{color:var(--muted);margin-right:12px}
article .fig{margin:18px 0}article .fig img,.eyecatch img{display:block;width:100%;height:auto;border-radius:14px}.eyecatch{margin:14px 0 6px}
.toc{border:1px solid var(--line);border-radius:14px;padding:12px 16px;margin:18px 0;font-size:14px}.toc ol{margin:6px 0 0;padding-left:1.4em}.toc li{margin:3px 0}
.lead-cta{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;background:#fff8e6;border:1px solid #f3dca0;border-radius:14px;padding:12px 14px;font-weight:700;font-size:14px}.lead-cta .btn{margin:0}
.direct{border:1px dashed var(--line);border-radius:14px;padding:14px 16px;margin:16px 0;font-size:14px}.direct p{margin:6px 0 10px}
.btn-chat{background:var(--teal);color:#fff}.btn-sub{background:#fff;color:var(--teal-d);border:1px solid var(--teal)}
@media (min-width:720px){h1{font-size:32px}}
`;

const DEFAULT_OG = '/lp/kaitori/img/og-top.jpg';
const abs = (path: string) => (/^https?:\/\//.test(path) ? path : `${KAITORI_ORIGIN}${path.startsWith('/') ? '' : '/'}${path}`);

function shell(o: { title: string; description: string; url: string; body: string; jsonld: unknown[]; ogImage?: string | null; ogAlt?: string; robots?: string }): string {
  const og = abs(o.ogImage || DEFAULT_OG);
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(o.title)}</title><meta name="description" content="${esc(o.description)}" /><link rel="canonical" href="${o.url}" />
<meta property="og:type" content="article" /><meta property="og:site_name" content="BUYMO 車買取" /><meta property="og:title" content="${esc(o.title)}" />
<meta property="og:description" content="${esc(o.description)}" /><meta property="og:url" content="${o.url}" /><meta property="og:image" content="${og}" />${o.ogImage ? `<meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" />` : ''}<meta property="og:image:alt" content="${esc(o.ogAlt || o.title)}" />
<meta name="twitter:card" content="summary_large_image" /><meta name="twitter:title" content="${esc(o.title)}" /><meta name="twitter:description" content="${esc(o.description)}" /><meta name="twitter:image" content="${og}" />${o.robots ? `<meta name="robots" content="${o.robots}" />` : ''}
<meta name="theme-color" content="#0A2C34" /><link rel="icon" href="/icon.png" />
<link rel="preconnect" href="https://fonts.googleapis.com" />${asyncStylesheet('https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;700;900&display=swap')}
${o.jsonld.map((j) => `<script type="application/ld+json">${json(j)}</script>`).join('\n')}
<style>${CSS}</style></head><body>
<header class="hd"><div class="wrap"><a class="logo" href="/"><img src="/lp/kaitori/img/logo.webp" alt="BUYMO" width="234" height="120" /><span>車買取</span></a><a class="tel" href="tel:+815017215674">050-1721-5674<small>24時間受付</small></a></div></header>
<main class="wrap">${o.body}</main>
<footer class="ft"><div class="wrap"><b>BUYMO（バイモ）車買取</b>　運営：合同会社アイズ／〒979-0204 福島県いわき市四倉町細谷字大町1番／古物商許可：福島県公安委員会 第25121A010859号<br />
<a href="/area">対応エリア</a><a href="https://buymo.me/company">会社概要</a><a href="https://buymo.me/tokushoho">特定商取引法に基づく表記</a><a href="https://buymo.me/privacy">プライバシーポリシー</a></div></footer>
<script src="/lp/track.js" defer></script>
</body></html>`;
}

function genreLinks(current?: string | null): string {
  return `<div class="glinks">${PUBLISHED_GENRES.map((g) => `<a href="/${g.slug}"${g.slug === current ? ' style="border-color:#0F766E"' : ''}>${esc(g.label)}の買取</a>`).join('')}<a href="https://haisha.buymo.me">廃車買取</a><a href="/area">福島県の対応エリア</a></div>`;
}

const CTA = `<div class="cta"><b>あなたの車、いくらで売れる？</b><p>7つ選ぶだけ・約1分。お名前・電話番号は不要です。</p>
<a class="btn btn-cta" href="/#satei" data-ev="cta_satei">かんたん査定をはじめる</a><br /><a class="btn btn-chat" href="/#chat" data-ev="chat">チャットで相談</a><a class="btn btn-line" href="https://lin.ee/XgqhlBu" data-ev="line">LINEで相談</a><a class="btn btn-tel" href="tel:+815017215674" data-ev="tel">電話で相談</a></div>`;

export function columnPageHtml(d: Draft<KaitoriColumnPayload>, opts: { robots?: string } = {}): string {
  const p = d.payload;
  const url = `${KAITORI_ORIGIN}/column/${p.slug}`;
  const genre = PUBLISHED_GENRES.find((g) => g.slug === p.genre);
  const faq = p.faqs?.length
    ? `<section class="faq" id="faq"><h2>よくあるご質問</h2>${p.faqs.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</section>`
    : '';
  const jsonld: unknown[] = [
    { '@context': 'https://schema.org', '@type': 'Article', headline: p.title, description: p.meta, datePublished: d.published_at, dateModified: d.updated_at, mainEntityOfPage: url,
      ...(p.ogImage || p.eyecatch ? { image: [abs((p.ogImage || p.eyecatch?.src) as string)] } : {}),
      author: { '@type': 'Organization', name: 'BUYMO（運営：合同会社アイズ）', url: 'https://buymo.me' }, publisher: { '@type': 'Organization', name: 'BUYMO（運営：合同会社アイズ）' } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'BUYMO 車買取', item: `${KAITORI_ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: '買取コラム', item: `${KAITORI_ORIGIN}/column` },
      { '@type': 'ListItem', position: 3, name: p.title, item: url },
    ] },
  ];
  if (p.faqs?.length) jsonld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: p.faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
  const body = `<nav class="crumb"><a href="/">BUYMO 車買取</a> › <a href="/column">買取コラム</a></nav>
<article><h1>${esc(p.title)}</h1><p class="date">BUYMO 車買取 担当者　${ymd(d.published_at)}${genre ? `　／　${esc(genre.label)}の買取` : ''}</p>
${p.eyecatch ? `<figure class="eyecatch"><img src="${esc(p.eyecatch.src)}" alt="${esc(p.eyecatch.alt)}" width="${p.eyecatch.width}" height="${p.eyecatch.height}" fetchpriority="high" decoding="async" /></figure>` : ''}
${p.html}</article>${faq}${CTA}
<h2 style="font-size:18px">車のジャンル別に見る</h2>${genreLinks(p.genre)}`;
  return shell({ title: `${p.title}｜BUYMO 車買取`, description: p.meta || p.title, url, body, jsonld, ogImage: p.ogImage, ogAlt: p.eyecatch?.alt, robots: opts.robots });
}

export function columnIndexHtml(list: Draft<KaitoriColumnPayload>[]): string {
  const url = `${KAITORI_ORIGIN}/column`;
  const items = list.length
    ? `<div class="list">${list.map((d) => `<a href="/column/${esc(d.payload.slug)}"><b>${esc(d.payload.title)}</b><small>${ymd(d.published_at)}　${esc(d.payload.meta)}</small></a>`).join('')}</div>`
    : '<p>まだ記事がありません。</p>';
  const body = `<nav class="crumb"><a href="/">BUYMO 車買取</a> › 買取コラム</nav><h1>車買取コラム</h1>
<p>車を売るときの査定のポイント・手続き・ジャンルごとの注意点をまとめています。</p>${items}${CTA}<h2 style="font-size:18px">車のジャンル別に見る</h2>${genreLinks()}`;
  return shell({
    title: '車買取コラム｜査定のポイント・手続き・高く売るコツ｜BUYMO', description: '車を売るときに知っておきたい査定のポイント・必要な手続き・ジャンルごとの注意点をまとめたBUYMOの車買取コラムです。', url, body,
    // 記事が無い間は中身の無いページなので検索に出さない（サイトマップにも載らない）。記事を公開すると自動で外れる
    robots: list.length ? undefined : 'noindex,follow',
    jsonld: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: '車買取コラム', url }],
  });
}
