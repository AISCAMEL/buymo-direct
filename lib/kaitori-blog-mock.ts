// 買取ブログ（kaitori.buymo.me）の確認用モック。公開前のPreview確認だけに使う。
// ・すべてのページに noindex（meta と X-Robots-Tag）を付け、サイトマップ・ナビには載せない。
// ・都道府県ページは「型」の確認用。地域のデータ（需要・車種の傾向・対応エリア）はまだ無いので、
//   〔要確認〕の枠で示し、それらしい内容を作らない。
// ・金額・相場の数値、「必ず高く売れる」などの言い切りは書かない。
import { KAITORI_ORIGIN, PUBLISHED_GENRES } from '@/lib/kaitori-genres';
import { TAKAKU_URU_IMAGES, BLOG_IMAGE_DIR, blogFigure, imageByKey } from '@/lib/kaitori-blog-images';

export const BLOG_MOCK_PAGES = ['index', 'takaku-uru', 'area-fukushima'] as const;
export type BlogMockPage = (typeof BLOG_MOCK_PAGES)[number];
export const isBlogMockPage = (p: string): p is BlogMockPage => (BLOG_MOCK_PAGES as readonly string[]).includes(p);

const BASE = '/api/kaitori-blog-mock';
const LP = '/lp/kaitori'; // 本番では kaitori.buymo.me の "/"
const TEL = '050-1721-5674';
const TEL_HREF = 'tel:+815017215674';
const LINE = 'https://lin.ee/XgqhlBu';
const DIRECT = 'https://buymo.me/sell';
const FUKUSHIMA_STOCK = `https://buymo.me/listings?pref=${encodeURIComponent('福島県')}`;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');

const CSS = `
:root{--teal:#0F766E;--teal-d:#0B5E57;--deep:#0A2C34;--ink:#16323a;--ink-2:#3d565d;--muted:#61777e;--line:#dde7ea;--tint:#eef6f5;--gold:#F5B82E;--coral:#e4572e;--bar-h:64px}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;font-family:"Noto Sans JP",system-ui,sans-serif;color:var(--ink);background:#fff;line-height:1.85;padding-bottom:calc(var(--bar-h) + env(safe-area-inset-bottom))}
a{color:var(--teal-d)}img{max-width:100%}
.mock{background:#fff4ef;border-bottom:2px dashed var(--coral);color:#8a2f14;font-size:12px;font-weight:700;padding:6px 16px;text-align:center}
.hd{position:sticky;top:0;z-index:20;background:#fff;border-bottom:1px solid var(--line)}
.hd-in{max-width:1120px;margin:0 auto;padding:0 12px;height:56px;display:flex;align-items:center;gap:10px}
.menu-btn{border:0;background:var(--tint);width:40px;height:40px;border-radius:10px;font-size:18px;cursor:pointer;color:var(--deep)}
.logo{text-decoration:none;color:var(--deep);font-weight:900;font-size:17px;display:inline-flex;align-items:center;gap:6px}.logo img{height:28px;width:auto}.logo span{font-size:12px;color:var(--teal)}
.hd-tel{margin-left:auto;text-decoration:none;font-weight:900;color:var(--deep);font-size:14px;white-space:nowrap;text-align:right;line-height:1.2}.hd-tel small{display:block;font-size:10px;color:var(--muted)}
.hd-satei{display:none;background:var(--gold);color:var(--deep);font-weight:900;text-decoration:none;padding:9px 14px;border-radius:10px;font-size:14px}
.layout{max-width:1120px;margin:0 auto;padding:0 16px;display:grid;grid-template-columns:minmax(0,1fr);gap:32px}
.crumb{font-size:12px;color:var(--muted);margin:14px 0 0}.crumb a{color:var(--muted)}
h1{font-size:25px;line-height:1.45;margin:8px 0 6px;text-wrap:balance}
.meta{font-size:12px;color:var(--muted);display:flex;flex-wrap:wrap;gap:4px 12px}
article h2{font-size:20px;line-height:1.5;margin:38px 0 10px;padding-left:12px;border-left:5px solid var(--teal);text-wrap:balance;scroll-margin-top:72px}
article h3{font-size:17px;margin:22px 0 6px}article p{margin:10px 0}article ul,article ol{padding-left:1.3em}article li{margin:4px 0}
.answer{background:var(--tint);border-radius:14px;padding:14px 16px;margin:16px 0}.answer b{display:block;color:var(--teal-d);font-size:13px;letter-spacing:.06em}
.lead-cta{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:14px 0;font-size:14px}
.lead-cta a.btn{margin:0}
.toc{border:1px solid var(--line);border-radius:14px;padding:12px 16px;margin:18px 0;font-size:14px}.toc b{font-size:13px;color:var(--muted)}.toc ol{margin:6px 0 0;padding-left:1.3em}.toc a{text-decoration:none}
.tbl{overflow-x:auto;margin:12px 0}.tbl table{border-collapse:collapse;min-width:520px;width:100%;font-size:14px}.tbl th,.tbl td{border:1px solid var(--line);padding:8px 10px;text-align:left;vertical-align:top}.tbl th{background:var(--tint)}
.card-cta{border:2px solid var(--teal);border-radius:16px;padding:16px;margin:26px 0;display:grid;gap:10px}
.card-cta b{font-size:17px}.card-cta p{margin:0;font-size:14px;color:var(--ink-2)}.card-cta .row{display:flex;flex-wrap:wrap;gap:8px}
.direct{background:#f7f9fa;border:1px solid var(--line);border-radius:16px;padding:16px;margin:22px 0}.direct b{display:block}.direct p{margin:6px 0 10px;font-size:14px;color:var(--ink-2)}
.end-cta{background:var(--deep);color:#fff;border-radius:18px;padding:22px 18px;margin:34px 0;text-align:center}
.end-cta b{display:block;font-size:19px;margin-bottom:6px}.end-cta p{margin:0 0 14px;color:#cfe3e1;font-size:14px}.end-cta .row{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:12px 18px;border-radius:12px;font-weight:900;text-decoration:none;border:0;font:inherit;font-weight:900;cursor:pointer;font-size:15px;line-height:1.3}
.btn-cta{background:var(--gold);color:var(--deep)}.btn-chat{background:var(--teal);color:#fff}.btn-line{background:#06C755;color:#fff}.btn-tel{background:#fff;color:var(--deep);border:1px solid var(--line)}.btn-sub{background:#fff;color:var(--teal-d);border:1.5px solid var(--teal)}
.btn small{font-weight:700;font-size:11px;opacity:.85}
.faq details{border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:8px 0}.faq summary{font-weight:700;cursor:pointer}
.links{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px;margin:10px 0 24px}
.links a,.links span{border:1px solid var(--line);border-radius:12px;padding:10px 12px;text-decoration:none;color:var(--ink);font-weight:700;font-size:14px}
.links span{color:var(--muted);font-weight:400;background:#fafbfb}
.todo{display:block;border:2px dashed var(--coral);background:#fff8f5;border-radius:12px;padding:10px 12px;margin:10px 0;font-size:14px;color:#7a2a12}
.todo b{display:inline-block;background:var(--coral);color:#fff;border-radius:6px;padding:0 6px;margin-right:6px;font-size:12px}
.chip{display:inline-block;border:1px solid var(--line);border-radius:999px;padding:2px 10px;font-size:12px;color:var(--ink-2);background:#fff}
.side{display:none}
.side-box{border:1px solid var(--line);border-radius:14px;padding:14px;margin-bottom:14px;font-size:14px}.side-box b{display:block;margin-bottom:6px}
.side-box ol{margin:0;padding-left:1.2em}.side-box a{text-decoration:none}
.side-cta{display:grid;gap:8px}
.list{display:grid;gap:12px;margin:12px 0}
.post{display:grid;gap:4px;border:1px solid var(--line);border-radius:14px;padding:14px;text-decoration:none;color:var(--ink)}
.post b{font-size:16px;line-height:1.5}.post small{color:var(--muted)}
.post.mockpost{border-style:dashed;color:var(--muted)}
.tabs{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;margin:12px 0}
.tabs a{flex:0 0 auto;border:1px solid var(--line);border-radius:999px;padding:6px 14px;text-decoration:none;font-size:14px;color:var(--ink);white-space:nowrap}
.tabs a[aria-current]{background:var(--deep);color:#fff;border-color:var(--deep)}
.roles{border:1px solid var(--line);border-radius:16px;padding:14px;margin:14px 0 22px;display:grid;gap:10px}
.roles>b{font-size:15px}.roles .grid{display:grid;gap:8px}
.roles .site{border:2px solid var(--teal);border-radius:12px;padding:10px 12px;font-size:14px;min-width:0}
.roles .site.k{border-color:var(--coral);background:#fff8f5}.roles .site code{font-weight:900;font-size:13px;word-break:break-all}
.roles .site ul{margin:4px 0 0;padding-left:1.2em}.roles .site.here{box-shadow:0 0 0 3px rgba(236,106,82,.18)}
.roles .arrow{text-align:center;font-size:12px;font-weight:700;color:var(--muted)}
.roles p{margin:0;font-size:13px;color:var(--ink-2)}
@media (min-width:720px){.roles .grid{grid-template-columns:1fr auto 1fr;align-items:stretch}.roles .arrow{align-self:center}}
.hub{border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin:12px 0;display:grid;gap:6px}
.hub>b{font-size:15px}.hub .to{font-size:12px;color:var(--muted);word-break:break-all}.hub .to em{font-style:normal;font-weight:700;color:var(--coral)}
.stock{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}
.stock div{border:1.5px dashed var(--line);border-radius:10px;padding:10px;font-size:12px;color:var(--muted);background:#fafbfb;min-height:70px}
.fig{margin:16px 0}.fig img{display:block;width:100%;height:auto;object-fit:contain;border-radius:14px;background:#f3f6f7}.fig figcaption{font-size:12px;color:var(--muted);margin-top:6px}
.fig .ph{aspect-ratio:16/9;border:2px dashed var(--coral);border-radius:14px;background:#fff8f5;display:flex;flex-direction:column;justify-content:center;gap:2px;padding:12px;font-size:12px;color:#7a2a12;word-break:break-all}.fig .ph b{font-size:13px}
.ft{background:#f5f8f9;color:var(--muted);font-size:12px;padding:22px 0;margin-top:40px}.ft .in{max-width:1120px;margin:0 auto;padding:0 16px}.ft a{color:var(--muted);margin-right:12px}
.bar{position:fixed;left:0;right:0;bottom:0;z-index:30;background:rgba(255,255,255,.97);border-top:1px solid var(--line);padding:8px 8px calc(8px + env(safe-area-inset-bottom));display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:6px}
.bar .btn{padding:10px 6px;font-size:14px;flex-direction:column;gap:0}
.drawer-ov{position:fixed;inset:0;background:rgba(7,30,36,.45);z-index:40;display:none}.drawer-ov.open{display:block}
.drawer{position:fixed;top:0;bottom:0;left:0;width:min(86vw,330px);background:#fff;z-index:41;transform:translateX(-100%);transition:transform .2s;display:flex;flex-direction:column}
.drawer.open{transform:none}
.drawer-hd{display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:1px solid var(--line);font-weight:900}
.drawer nav{flex:1;overflow:auto;padding:4px 0}
.drawer .grp{font-size:11px;letter-spacing:.08em;color:var(--muted);font-weight:700;padding:14px 20px 4px}
.drawer nav a{display:block;padding:11px 20px;text-decoration:none;color:var(--ink);font-weight:700;border-bottom:1px solid #eef3f2}
.drawer nav a.sub{padding-left:34px;font-weight:400;font-size:14px}
.drawer-ft{display:grid;gap:8px;padding:12px 16px calc(12px + env(safe-area-inset-bottom));border-top:1px solid var(--line)}
.dlg{position:fixed;inset:0;display:none;place-items:center;background:rgba(7,30,36,.45);z-index:50;padding:16px}.dlg.open{display:grid}
.dlg-in{background:#fff;border-radius:16px;max-width:380px;padding:18px;font-size:14px}
:focus-visible{outline:3px solid var(--gold);outline-offset:2px}
@media (min-width:720px){h1{font-size:31px}.hd-satei{display:inline-block}}
@media (min-width:1024px){
  body{padding-bottom:0}.bar{display:none}
  .layout{grid-template-columns:minmax(0,1fr) 300px}
  .side{display:block;padding-top:18px}.side-sticky{position:sticky;top:76px}
  .toc.inline{display:none}
}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}.drawer{transition:none}}
`;

const SCRIPT = `<script>
(function(){
  var d=document.getElementById('drawer'),ov=document.getElementById('drawerOv');
  function set(o){d.classList.toggle('open',o);ov.classList.toggle('open',o);d.setAttribute('aria-hidden',o?'false':'true');}
  document.getElementById('menuBtn').addEventListener('click',function(){set(true);});
  document.getElementById('drawerClose').addEventListener('click',function(){set(false);});
  ov.addEventListener('click',function(){set(false);});
  var dlg=document.getElementById('chatDlg');
  document.querySelectorAll('[data-chat]').forEach(function(b){b.addEventListener('click',function(e){e.preventDefault();set(false);dlg.classList.add('open');});});
  document.getElementById('chatDlgClose').addEventListener('click',function(){dlg.classList.remove('open');});
})();
</script>`;


function drawer(): string {
  return `<div class="drawer-ov" id="drawerOv"></div>
<div class="drawer" id="drawer" aria-hidden="true" role="dialog" aria-label="メニュー">
  <div class="drawer-hd"><span>メニュー</span><button type="button" class="menu-btn" id="drawerClose" aria-label="メニューを閉じる">×</button></div>
  <nav aria-label="サイトメニュー">
    <div class="grp">査定・相談</div>
    <a href="${LP}#satei">かんたん査定（約1分・無料）</a>
    <a href="#" data-chat>チャットで査定・相談</a>
    <a href="${LINE}" target="_blank" rel="noopener">LINEで写真を送って査定</a>
    <div class="grp">車買取ブログ</div>
    <a href="${BASE}/index">ブログ一覧</a>
    <a class="sub" href="${BASE}/index#basics">売る前の基本</a>
    <a class="sub" href="${BASE}/index#docs">手続き・書類</a>
    <a class="sub" href="${BASE}/index#area">都道府県別</a>
    <div class="grp">車のジャンル別</div>
    ${PUBLISHED_GENRES.map((g) => `<a class="sub" href="${LP}/${g.slug}">${esc(g.label)}の買取</a>`).join('\n    ')}
    <div class="grp">ほかの売り方</div>
    <a href="https://haisha.buymo.me">廃車買取</a>
  </nav>
  <div class="drawer-ft">
    <a class="btn btn-cta" href="${LP}#satei">かんたん査定をはじめる</a>
    <a class="btn btn-tel" href="${TEL_HREF}">電話 ${TEL}（24時間受付）</a>
  </div>
</div>`;
}

function shell(o: { title: string; description: string; path: string; main: string; side: string; jsonld: unknown[] }): string {
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="robots" content="noindex, nofollow" />
<title>${esc(o.title)}</title><meta name="description" content="${esc(o.description)}" />
<!-- 本番での正規URL（予定）：${KAITORI_ORIGIN}${o.path} 。モックのため canonical は出さない -->
<meta name="theme-color" content="#0A2C34" /><link rel="icon" href="/icon.png" />
<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;700;900&display=swap" />
${o.jsonld.map((j) => `<script type="application/ld+json">${json(j)}</script>`).join('\n')}
<style>${CSS}</style></head><body>
<div class="mock" data-mock-notice>確認用のモックです（公開前・検索除外）。本番の予定URL：kaitori.buymo.me${esc(o.path)}</div>
<header class="hd"><div class="hd-in">
  <button type="button" class="menu-btn" id="menuBtn" aria-label="メニューを開く" aria-controls="drawer">☰</button>
  <a class="logo" href="${LP}"><img src="/brand/buymo-logo.png" alt="BUYMO" width="1089" height="559" /><span>車買取</span></a>
  <a class="hd-satei" href="${LP}#satei">無料査定</a>
  <a class="hd-tel" href="${TEL_HREF}">${TEL}<small>電話で相談・24時間受付</small></a>
</div></header>
${drawer()}
<div class="layout"><main>${o.main}</main><aside class="side" aria-label="査定・目次"><div class="side-sticky">${o.side}</div></aside></div>
<footer class="ft"><div class="in"><b>BUYMO（バイモ）車買取</b>　運営：合同会社アイズ／〒979-0204 福島県いわき市四倉町細谷字大町1番／古物商許可：福島県公安委員会 第25121A010859号<br />
<a href="${BASE}/index">車買取ブログ</a><a href="https://buymo.me/company">会社概要</a><a href="https://buymo.me/tokushoho">特定商取引法に基づく表記</a><a href="https://buymo.me/privacy">プライバシーポリシー</a></div></footer>
<div class="bar" role="region" aria-label="査定・相談">
  <a class="btn btn-cta" href="${LP}#satei">無料査定<small>約1分</small></a>
  <a class="btn btn-chat" href="#" data-chat>チャット<small>その場で質問</small></a>
  <a class="btn btn-line" href="${LINE}" target="_blank" rel="noopener">LINE<small>写真で査定</small></a>
</div>
<div class="dlg" id="chatDlg" role="dialog" aria-modal="true" aria-label="チャット（モック）"><div class="dlg-in">
  <b>チャットで査定・相談（モック）</b>
  <p>本番では、ここで買取LPと同じチャットがページ内に開きます（ページを移動せずに質問・査定の相談ができる形）。モックのため、送信はできません。</p>
  <button type="button" class="btn btn-sub" id="chatDlgClose">閉じる</button>
</div></div>
${SCRIPT}
</body></html>`;
}

function sideCta(toc?: { id: string; label: string }[]): string {
  const tocBox = toc ? `<div class="side-box"><b>目次</b><ol>${toc.map((t) => `<li><a href="#${t.id}">${esc(t.label)}</a></li>`).join('')}</ol></div>` : '';
  return `${tocBox}<div class="side-box"><b>あなたの車、いくらで売れる？</b><p style="margin:0 0 10px;font-size:13px;color:var(--ink-2)">7つ選ぶだけ・約1分。お名前・電話番号は不要です。</p>
<div class="side-cta"><a class="btn btn-cta" href="${LP}#satei">かんたん査定をはじめる</a><a class="btn btn-chat" href="#" data-chat>チャットで相談</a><a class="btn btn-line" href="${LINE}" target="_blank" rel="noopener">LINEで写真を送る</a></div>
<p style="margin:10px 0 0;font-size:12px;color:var(--muted)">お電話：<a href="${TEL_HREF}">${TEL}</a>（24時間受付）</p></div>`;
}

const cardCta = (title: string, text: string) => `<div class="card-cta" data-cta="mid"><b>${title}</b><p>${text}</p>
<div class="row"><a class="btn btn-cta" href="${LP}#satei">かんたん査定（約1分）</a><a class="btn btn-chat" href="#" data-chat>チャットで聞く</a></div></div>`;

const endCta = `<div class="end-cta" data-cta="end"><b>まずは、いまの査定額を知るところから</b><p>査定・相談は無料です。売るかどうかは、金額を見てから決められます。</p>
<div class="row"><a class="btn btn-cta" href="${LP}#satei">かんたん査定をはじめる</a><a class="btn btn-chat" href="#" data-chat>チャットで相談</a><a class="btn btn-line" href="${LINE}" target="_blank" rel="noopener">LINEで写真を送る</a></div>
<p style="margin:12px 0 0;font-size:13px">お電話でも受け付けています：<a style="color:#fff" href="${TEL_HREF}">${TEL}</a>（24時間受付）</p></div>`;

const directBox = `<div class="direct" data-cta="direct"><b>時間をかけてもよい場合は、自分で出品する方法もあります</b>
<p>BUYMO Directでは、車を自分で出品して買い手を探せます。買取よりも売れるまでに時間がかかることがあり、やり取りもご自身で進める形です。どちらが合うか迷うときは、担当者にご相談ください。</p>
<a class="btn btn-sub" href="${DIRECT}">BUYMO Directで出品する方法を見る</a></div>`;

function genreLinks(): string {
  return `<div class="links">${PUBLISHED_GENRES.map((g) => `<a href="${LP}/${g.slug}">${esc(g.label)}の買取</a>`).join('')}<a href="https://haisha.buymo.me">廃車買取</a></div>`;
}

function crumbLd(items: { name: string; path: string }[]) {
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: `${KAITORI_ORIGIN}${encodeURI(it.path)}` })) };
}
const ORG = { '@type': 'Organization', name: 'BUYMO（運営：合同会社アイズ）', url: 'https://buymo.me' };

// ───────── 記事：車を高く売る方法は？（旧 ucars archives/113 を統合） ─────────
type Faq = { q: string; a: string };
const PILLAR_FAQ: Faq[] = [
  { q: 'ネットの査定額は、そのまま売値になりますか？', a: 'いいえ。ネットの査定額は、入力した情報と標準的な状態を前提にした目安です。実際の金額は、実車の状態・修復歴・装備・そのときの需要を確認してから決まります。' },
  { q: '修復歴があると、売れないのですか？', a: '売ることはできます。修復歴は査定額が下がる要因になりますが、修理の場所や内容によって影響の大きさは変わります。隠さずに伝えていただくと、その後の手続きもスムーズです。' },
  { q: '走行距離が多い車でも査定してもらえますか？', a: 'はい、査定できます。走行距離は目安のひとつで、整備の記録や車の状態もあわせて見ます。多走行車の買取ページでも、見られる点を説明しています。' },
  { q: '車が汚れたままでも査定してもらえますか？', a: 'はい、査定はできます。ただ、車内の汚れやにおいは査定で見られる点のひとつなので、できる範囲で掃除しておくと状態を正しく見てもらいやすくなります。' },
  { q: 'キズやへこみは直してから売ったほうがよいですか？', a: '小さなキズやへこみは、直さずにそのまま査定を受けるのが基本です。修理にかかる費用が、査定額の上がり幅より大きくなることがあるためです。気になる場合は、直す前に担当者へご相談ください。' },
  { q: '査定を受けたら、必ず売らないといけませんか？', a: 'いいえ。査定額を見てから、売るかどうかを決められます。査定・相談は無料です。' },
  { q: 'ローンが残っている車でも売れますか？', a: '売れる場合があります。車検証の所有者がローン会社などになっているときは、残りのローンの精算や名義の手続きが必要です。車検証を見ながら担当者が確認します。' },
];
const PILLAR_TOC = [
  { id: 'soba', label: 'ネットで売値の目安を調べられる？' },
  { id: 'hyoujun', label: 'ネット査定は、どんな車が前提？' },
  { id: 'shufuku', label: '修復歴とは？査定にどう影響する？' },
  { id: 'jotai', label: '状態が良いと、目安より高くなる？' },
  { id: 'kimari', label: '査定額は何で決まる？' },
  { id: 'junbi', label: '売る前にできる準備は？' },
  { id: 'tsutaeru', label: '査定のときに何を伝える？' },
  { id: 'timing', label: 'いつ売るのがいい？' },
  { id: 'urikata', label: '買取と自分で出品、どちらがいい？' },
  { id: 'shorui', label: '必要な書類は？' },
  { id: 'faq', label: 'よくあるご質問' },
];

/** 旧記事からの移植メモ（モックだけに出す。本番の記事には出さない） */
const MIGRATION_NOTE = `<div class="todo" data-migration><b>移植メモ（モック用・本番には出さない）</b>
旧記事 ucars.carmelonline.jp/archives/113「車を高く売る方法 - 車買取カーメル」を、この記事に統合しました。同じ検索語の記事を2本にしないため、旧記事は新しく1本作らず、この記事（予定URL：kaitori.buymo.me/column/takaku-uru）へ転送する想定です。
<ul>
<li>引き継いだ論点：ネットで売値の目安を調べられる／事前に相場を調べる／無料の概算査定／ネット査定は標準状態が前提（目安：1年1万キロ程度・修復歴なし）／修復歴は骨格部分の修理の跡で査定が下がる要因／状態が良ければネット査定より高くなる可能性</li>
<li>書き直した点：言い切りをやめ「状態・走行距離・修復歴・需要で変わる目安」に。カーメルの名前・旧電話番号・旧査定フォームは使わず、BUYMOのかんたん査定・チャット・LINEへ。</li>
<li>未確認：旧記事の本文の全文・見出し・画像・公開日・ほかの論点（作業環境から旧ページを開けないため。上の論点はご提示の要点による）</li>
</ul></div>`;

function pillarPage(): string {
  const path = '/column/takaku-uru';
  const title = '車を高く売る方法は？相場の調べ方と、査定額が変わる理由';
  const desc = '車の売値の目安は、ネットの査定で調べられます。ただしネット査定は標準的な状態が前提の目安で、実際の査定額は走行距離・修復歴・状態・需要で変わります。相場の調べ方と、売る前にできる準備をBUYMO車買取の担当者がまとめました。';
  const img = (k: string, eager = false) => blogFigure(imageByKey(k), { eager });
  const main = `<nav class="crumb" aria-label="パンくず"><a href="${LP}">BUYMO 車買取</a> › <a href="${BASE}/index">車買取ブログ</a> › <a href="${BASE}/index#basics">売る前の基本</a></nav>
<article>
<h1>${title}</h1>
<p class="meta"><span>BUYMO 車買取 担当者</span><span>公開日：〔公開時に記入〕</span><span>更新日：〔公開時に記入〕</span><span class="chip">売る前の基本</span></p>
${MIGRATION_NOTE}
${img('hero', true)}

<div class="answer" data-block="conclusion"><b>結論</b>
まずはネットの査定で、いまの売値の目安を調べておくのがおすすめです。ただしネットの査定額は、標準的な状態（目安として1年1万キロ程度の走行・修復歴なし）を前提にした目安です。<br />
実際の査定額は、走行距離・修復歴・内外装の状態・その車の需要で上下します。状態がよい車は目安より高くなることもあれば、修復歴などで下がることもあります。目安を知ったうえで、記録をそろえる・きれいにする・正直に伝える・売り方を比べる、の4つを準備しましょう。</div>

<div class="lead-cta" data-cta="lead"><span>先に、いまの売値の目安を知りたい方は</span><a class="btn btn-cta" href="${LP}#satei">かんたん査定（約1分）</a></div>

<nav class="toc inline" aria-label="目次"><b>目次</b><ol>${PILLAR_TOC.map((t) => `<li><a href="#${t.id}">${t.label}</a></li>`).join('')}</ol></nav>

<h2 id="soba">自分の車がいくらで売れそうか、ネットで調べられる？</h2>
<p><strong>調べられます。年式・車種・走行距離などを入力すると、売値の目安が分かります。</strong>売るかどうか決める前に、相場の目安を知っておくと、査定額を見たときに判断しやすくなります。</p>
${img('soba')}
<ul>
<li>BUYMOの<a href="${LP}#satei">かんたん査定</a>は、7つの項目を選ぶだけ・約1分。お名前や電話番号の入力はいりません。</li>
<li>入力で迷う項目は、<a href="#" data-chat>チャット</a>で担当者に聞けます。写真を送って相談したい場合は<a href="${LINE}" target="_blank" rel="noopener">LINE</a>もご利用いただけます。</li>
</ul>
<p>ネットで分かるのは、あくまで「目安」です。次の見出しで、目安と実際の査定額がずれる理由を説明します。</p>

<h2 id="hyoujun">ネット査定の金額は、どんな車を前提にしている？</h2>
<p><strong>多くの場合、「標準的な状態の車」を前提にしています。</strong>一般に、走行距離は1年あたり1万キロ程度、修復歴がないことが、標準的な状態の目安としてよく使われます。</p>
${img('hyoujun')}
<ul>
<li><b>走行距離</b>：年式に対して走行距離が多いと、目安より下がりやすくなります。少ない場合は評価されやすい傾向があります。</li>
<li><b>修復歴</b>：修復歴がある車は、目安より下がる要因になります。</li>
<li><b>内外装・装備</b>：キズ・汚れ・においや、装備の有無も、入力だけでは分からない部分です。</li>
</ul>
<p>この前提からどれだけ離れているかで、実際の査定額は上にも下にも動きます。</p>

<h2 id="shufuku">修復歴とは？査定にどう影響する？</h2>
<p><strong>修復歴とは、車の骨格（フレーム）部分に大きな損傷を受け、修理した跡があることです。</strong>ドアやバンパーの小さなキズ・へこみを直しただけでは、ふつう修復歴にはなりません。</p>
${img('shufuku')}
<ul>
<li>骨格部分は、車の強さや走りに関わる大事な部分のため、修理の跡があると査定額が下がる要因になります。</li>
<li>どれだけ下がるかは、修理した場所・範囲・修理の内容によって変わります。</li>
<li>修復歴は、査定のときに分かることがほとんどです。分かっている場合は、先に伝えておくと話が早く進みます。</li>
</ul>
<p>事故にあった車や動かない車は、<a href="${LP}/jiko">事故車・不動車の買取</a>のページでも流れを説明しています。</p>

<h2 id="jotai">状態が良ければ、ネット査定の目安より高くなることはある？</h2>
<p><strong>あります。ただし、いつも上がるとは限りません。</strong>実際の査定では、ネットでは分からない車の状態を確認します。</p>
${img('satei')}
<ul>
<li>走行距離が年式のわりに少ない、内外装がきれい、整備の記録がそろっている——こうした車は、目安より評価される場合があります。</li>
<li>反対に、修復歴・不具合・強いにおいなどがあると、目安より下がる場合があります。</li>
<li>同じ車でも、時期や地域の需要で金額は変わります。</li>
</ul>
<p>目安と実際の査定額に差が出たときは、理由を担当者に聞いてみてください。BUYMOでは、査定額の理由もあわせてご説明します。</p>

${cardCta('ネットの目安を確認してから、実際の査定へ', '7つ選ぶだけ・約1分。お名前・電話番号は不要です。わからないところは、チャットで担当者に聞けます。')}

<h2 id="kimari">査定額は何で決まる？</h2>
<p><strong>査定額は、車そのものの条件と、その車を欲しい人がどれだけいるかで決まります。</strong>同じ車種でも、状態や時期、地域によって金額は変わります。</p>
<ul>
<li><b>年式・走行距離</b>：新しく、走行距離が少ないほど評価されやすい傾向があります。</li>
<li><b>グレード・色・装備</b>：人気のグレードや色、純正のナビ・安全装備などは評価の対象になります。</li>
<li><b>修復歴・不具合</b>：骨格部分を直した跡（修復歴）や不具合は、評価が下がる要因になります。</li>
<li><b>内外装の状態</b>：キズ・へこみ、シートの汚れ、においなどを見ます。</li>
<li><b>需要</b>：その車種を求める人の多さ。季節や地域、モデルチェンジなどで変わります。</li>
</ul>
<p>軽自動車・ミニバン・SUVなど、ジャンルごとに見られやすい点は<a href="#genre-links">ジャンル別のページ</a>で説明しています。</p>

<h2 id="junbi">売る前にできる準備は？</h2>
<p><strong>お金をかけずにできる準備が中心です。</strong>査定の前に、次のことを確認しておきましょう。</p>
${img('junbi')}
<h3>整備記録簿・取扱説明書・スペアキーをそろえる</h3>
<p>点検や整備の記録（整備記録簿・メンテナンスノート）は、これまで手入れされてきたことを示す材料になります。取扱説明書やスペアキーもそろっているか確認しましょう。</p>
<h3>車内を掃除し、私物を降ろす</h3>
<p>車内のごみや私物を片付け、掃除機をかけておくと、状態を正しく見てもらいやすくなります。たばこやペットのにおいが気になる場合は、換気しておきましょう。</p>
<h3>純正部品があれば用意する</h3>
<p>ホイールやナビなどを社外品に替えている場合、外した純正部品が残っていれば一緒に出せるよう用意しておきます。</p>
<h3>小さなキズは、無理に直さない</h3>
<p>修理の費用が、査定額の上がり幅より大きくなることがあります。直すかどうか迷うときは、直す前にご相談ください。</p>

<h2 id="tsutaeru">査定のときに何を伝えればいい？</h2>
<p><strong>修復歴や不具合は、先に伝えるのが結果的に安心です。</strong>あとから分かると、査定額の見直しや手続きのやり直しにつながることがあります。</p>
<ul>
<li>事故や修理の有無、気になる音・警告灯など</li>
<li>付いている装備・オプション、交換した部品</li>
<li>点検や整備の履歴、タイヤ・バッテリーの交換時期</li>
</ul>

<h2 id="timing">いつ売るのがいい？</h2>
<p><strong>「いつが一番よいか」は、車種や地域、車の状態によって違います。</strong>一般的には、次のような節目の前に考える方が多くいます。</p>
<ul>
<li>車検の前（車検費用をかける前に、売るかどうか決めたい場合）。車検が切れた車は<a href="${LP}/shaken-gire">車検切れの買取</a>のページへ</li>
<li>モデルチェンジの前後</li>
<li>走行距離が大きな節目を超える前（多走行の車は<a href="${LP}/tasoukou">多走行車の買取</a>のページへ）</li>
</ul>
<p>どの時期が合うかは、査定のときに担当者へご相談ください。</p>

<h2 id="urikata">買取と自分で出品、どちらがいい？</h2>
<p><strong>早く・手間なく売りたいなら買取、時間をかけてもよいなら自分で出品する方法もあります。</strong></p>
<div class="tbl"><table><thead><tr><th></th><th>買取（BUYMO 車買取）</th><th>自分で出品（BUYMO Direct）</th></tr></thead><tbody>
<tr><th>売り先</th><td>BUYMOが買い取ります</td><td>出品を見た買い手に売ります</td></tr>
<tr><th>売れるまで</th><td>査定額に納得すれば、その後の手続きに進めます</td><td>買い手が見つかるまで時間がかかることがあります</td></tr>
<tr><th>手間</th><td>手続きは担当者が案内します</td><td>出品・やり取りをご自身で進めます</td></tr>
<tr><th>向いている方</th><td>早く・手間なく売りたい方</td><td>時間をかけて買い手を探したい方</td></tr>
</tbody></table></div>
${img('soudan')}
${directBox}

<h2 id="shorui">必要な書類は？</h2>
<p><strong>普通自動車と軽自動車で、必要な書類が違います。</strong>主なものは次のとおりです。くわしくは査定のときにご案内します。</p>
<ul>
<li>自動車検査証（車検証）</li>
<li>自賠責保険の証明書</li>
<li>リサイクル券</li>
<li>普通自動車の場合：印鑑登録証明書・実印 など</li>
<li>軽自動車の場合：認印 など</li>
</ul>
<p>住所や氏名が車検証と変わっている場合は、追加の書類が必要になることがあります。</p>
<span class="todo"><b>要確認</b>書類の一覧は、公開前に担当者の実務（いま実際にお願いしている書類）と照らし合わせて確定します。</span>

<section class="faq" id="faq"><h2>よくあるご質問</h2>
${PILLAR_FAQ.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('\n')}
</section>
</article>
${endCta}
<section data-related>
<h2 style="font-size:18px">あわせて読みたい</h2>
<div class="links"><span>名義変更の流れ（準備中）</span><span>ローンが残っている車を売るとき（準備中）</span><span>車検前に売るか迷ったら（準備中）</span></div>
<h2 style="font-size:18px">お住まいの地域から探す</h2>
<div class="links"><a href="${BASE}/area-fukushima">福島県で車を売るとき</a><span>宮城県（準備中）</span><span>茨城県（準備中）</span></div>
<h2 id="genre-links" style="font-size:18px">車のジャンル別に見る</h2>
${genreLinks()}
</section>`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'Article', headline: title, description: desc, mainEntityOfPage: `${KAITORI_ORIGIN}${path}`, image: TAKAKU_URU_IMAGES.filter((i) => i.key === 'hero').map((i) => `${KAITORI_ORIGIN}${BLOG_IMAGE_DIR}/${i.file}`), author: ORG, publisher: ORG, datePublished: '〔公開時〕', dateModified: '〔公開時〕', inLanguage: 'ja' },
    crumbLd([{ name: 'BUYMO 車買取', path: '/' }, { name: '車買取ブログ', path: '/column' }, { name: '売る前の基本', path: '/column/category/basics' }, { name: title, path }]),
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: PILLAR_FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
  ];
  return shell({ title: `${title}｜BUYMO 車買取`, description: desc, path, main, side: sideCta(PILLAR_TOC), jsonld });
}

// ───────── 都道府県ページの型（福島県） ─────────
const todo = (label: string, text: string) => `<span class="todo"><b>${label}</b>${text}</span>`;

function areaPage(): string {
  const path = '/area/福島県';
  const title = '福島県で車を売るとき｜査定の受け方と地域のポイント';
  const desc = '福島県で車を売るときの査定の受け方、地域で多いご相談、手続きの窓口をまとめました。BUYMO 車買取（本店：いわき市）の担当者がご案内します。';
  const toc = [
    { id: 'a-ketsuron', label: '福島県で車を売るときの要点' },
    { id: 'a-uketsuke', label: '査定の受け方と対応エリア' },
    { id: 'a-keikou', label: '福島県で多いご相談' },
    { id: 'a-tetsuzuki', label: '手続きの窓口' },
    { id: 'a-faq', label: '福島県のよくあるご質問' },
    { id: 'a-links', label: '福島県のページからのリンク' },
  ];
  const main = `<nav class="crumb" aria-label="パンくず"><a href="${LP}">BUYMO 車買取</a> › <a href="${BASE}/index">車買取ブログ</a> › <a href="${BASE}/index#area">都道府県別</a> › 福島県</nav>
<article>
<h1>${title}</h1>
<p class="meta"><span>BUYMO 車買取 担当者</span><span>最終確認日：〔確認日を記入〕</span><span class="chip">都道府県別</span></p>
${todo('型のサンプル', 'このページは、都道府県ページの「型」を確認するためのものです。赤い枠は、公開前に実データや担当者への確認で埋める項目です。埋まらない項目があるあいだは公開しません。')}

<div class="answer" data-block="conclusion" id="a-ketsuron"><b>結論</b>
福島県で車を売るときは、〔要確認：査定の受け方。例：出張査定・店舗・LINEのどれに対応しているか〕で査定を受けられます。〔要データ：福島県で多いご相談の傾向を1文で〕。まずはかんたん査定かチャットで、いまの査定額の目安を確認してください。</div>

<div class="lead-cta" data-cta="lead"><span>福島県から査定を申し込む</span><a class="btn btn-cta" href="${LP}#satei">かんたん査定（約1分）</a><a class="btn btn-chat" href="#" data-chat>チャットで相談</a></div>

<h2 id="a-uketsuke">査定の受け方と対応エリア</h2>
<p><strong>BUYMO 車買取の本店は、福島県いわき市四倉町にあります。</strong></p>
${todo('要確認', '出張査定に伺える市町村と、伺えない地域の扱い（LINE査定・引き取りなど）。県内すべてに対応とまとめて書かず、確認できた市町村だけを書く。')}
${todo('要確認', '店舗に持ち込む場合の受付時間・予約の要否。')}

<h2 id="a-keikou">福島県で多いご相談</h2>
${todo('要データ', '直近の福島県からの査定申込を集計し、多いジャンル（軽自動車・SUV・ミニバンなど）を上位3つまで。件数そのものは載せず、順位だけを書く。')}
${todo('要取材', '担当者への聞き取り：雪道・寒冷地の装備（4WD・スタッドレスタイヤ）を査定でどう見ているか、地域でよく受ける質問。')}
<p>ジャンルごとの注意点は、それぞれのページでくわしく説明しています。</p>
${genreLinks()}

${cardCta('福島県から、いまの査定額を確認', '7つ選ぶだけ・約1分。わからないところは、チャットで担当者に聞けます。')}

<h2 id="a-tetsuzuki">手続きの窓口</h2>
<p><strong>名義変更などの手続きは、BUYMOの担当者が案内します。</strong></p>
${todo('要確認', '福島県内の運輸支局・自動車検査登録事務所と、軽自動車検査協会の窓口の名称・所在地を、公式の情報で確認して記載する。')}
<p>必要な書類は、<a href="${BASE}/takaku-uru#shorui">車を高く売る方法は？（必要な書類）</a>にまとめています。</p>

<section class="faq" id="a-faq"><h2>福島県のよくあるご質問</h2>
${todo('要取材', '福島県のお客様から実際に受けた質問を3〜5問。回答は担当者が確認したものだけを載せる。')}
<details><summary>いわき市の店舗に車を持ち込めますか？</summary><p>〔要確認：持ち込みの可否・受付時間・予約の要否〕</p></details>
</section>
</article>
<section id="a-links" data-area-links>
<h2>福島県のページからのリンク</h2>
<p style="font-size:13px;color:var(--muted)">都道府県ページは、査定・ジャンル別LP・関連ブログ・近隣県・BUYMO Directの在庫をつなぐ「入口」にする案です。各ブロックの下に、本番でのリンク先の想定を書いています。</p>

<div class="hub" data-hub="satei"><b>① 査定導線</b>
<div class="row" style="display:flex;flex-wrap:wrap;gap:8px"><a class="btn btn-cta" href="${LP}#satei">かんたん査定（約1分）</a><a class="btn btn-chat" href="#" data-chat>チャットで査定</a><a class="btn btn-line" href="${LINE}" target="_blank" rel="noopener">LINEで査定</a></div>
<span class="to"><em>リンク先の想定：</em>kaitori.buymo.me/#satei（地域を福島県で選んだ状態で開く案）／チャット査定／LINE</span></div>

<div class="hub" data-hub="genre"><b>② ジャンル別LP</b>
${genreLinks()}
<span class="to"><em>リンク先の想定：</em>kaitori.buymo.me/&lt;ジャンル&gt;（軽自動車・SUV など公開済みのLP）、廃車は haisha.buymo.me</span></div>

<div class="hub" data-hub="blog"><b>③ 関連ブログ</b>
<div class="links"><a href="${BASE}/takaku-uru">車を高く売る方法は？相場の調べ方と、査定額が変わる理由</a><span>名義変更の流れ（準備中）</span><span>ローンが残っている車を売るとき（準備中）</span></div>
<span class="to"><em>リンク先の想定：</em>kaitori.buymo.me/column/&lt;記事&gt;（全国共通の記事。県ページごとに同じ内容の記事は作らない）</span></div>

<div class="hub" data-hub="near"><b>④ 近隣県</b>
<div class="links"><span>宮城県（準備中）</span><span>山形県（準備中）</span><span>新潟県（準備中）</span><span>栃木県（準備中）</span><span>茨城県（準備中）</span></div>
<span class="to"><em>リンク先の想定：</em>kaitori.buymo.me/area/宮城県 など（地域の情報が確認できた県から公開）</span></div>

<div class="hub" data-hub="direct-stock"><b>⑤ 福島県のBUYMO Direct在庫</b>
<p style="margin:0;font-size:14px;color:var(--ink-2)">福島県で出品されている車を、BUYMO Directで見られます。</p>
<div class="stock" aria-label="在庫カードの枠（サンプル）"><div>在庫カードの枠（サンプル）<br>実際の在庫を表示</div><div>在庫カードの枠（サンプル）</div><div>在庫カードの枠（サンプル）</div></div>
<a class="btn btn-sub" href="${FUKUSHIMA_STOCK}">福島県の在庫をBUYMO Directで見る</a>
<span class="to"><em>リンク先の想定：</em>buymo.me/listings?pref=福島県（車両検索の県で絞り込んだ一覧）。モックでは車両を表示せず、枠だけを置いています。</span></div>
</section>
${endCta}`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'Article', headline: title, description: desc, mainEntityOfPage: `${KAITORI_ORIGIN}${encodeURI(path)}`, author: ORG, publisher: ORG, about: { '@type': 'AdministrativeArea', name: '福島県' }, inLanguage: 'ja' },
    crumbLd([{ name: 'BUYMO 車買取', path: '/' }, { name: '車買取ブログ', path: '/column' }, { name: '都道府県別', path: '/area' }, { name: '福島県', path }]),
  ];
  return shell({ title: `${title}｜BUYMO 車買取`, description: desc, path, main, side: sideCta(toc), jsonld });
}

// ───────── ブログ一覧 ─────────
function indexPage(): string {
  const path = '/column';
  const title = '車買取ブログ';
  const desc = '車を売る前の準備、手続き・書類、都道府県ごとの査定の受け方を、BUYMO 車買取の担当者がまとめています。';
  const regions: { name: string; prefs: { label: string; href?: string }[] }[] = [
    { name: '東北', prefs: [{ label: '福島県', href: `${BASE}/area-fukushima` }, { label: '宮城県' }, { label: '山形県' }, { label: '岩手県' }, { label: '秋田県' }, { label: '青森県' }] },
    { name: '関東', prefs: [{ label: '茨城県' }, { label: '栃木県' }, { label: '群馬県' }, { label: '埼玉県' }, { label: '千葉県' }, { label: '東京都' }, { label: '神奈川県' }] },
  ];
  const main = `<nav class="crumb" aria-label="パンくず"><a href="${LP}">BUYMO 車買取</a> › 車買取ブログ</nav>
<h1>車買取ブログ</h1>
<p>車を売る前の準備、手続き・書類、お住まいの地域での査定の受け方をまとめています。</p>
<div class="roles" data-role-map><b>サイトの役割分担（案・モック用の説明）</b>
<div class="grid">
<div class="site k here"><code>kaitori.buymo.me</code>　買取LP＋メディア<ul><li>買取LP</li><li>ジャンル別LP</li><li>買取ブログ（このページ）</li><li>都道府県ページ</li></ul></div>
<div class="arrow">査定・出品は<br>こちらへ →</div>
<div class="site"><code>buymo.me</code>　BUYMO本体<ul><li>BUYMO本体</li><li>無料査定</li><li>BUYMO Direct 車両検索</li><li>出品</li></ul></div>
</div>
<p>ブログは BUYMO Direct に埋め込まず、kaitori.buymo.me で育てます。記事からは無料査定・チャット査定・LINE へ。BUYMO Direct（自分で出品）への案内は、記事内の「売り方の比較」の欄だけに置きます。都道府県ページからは、その県のBUYMO Direct在庫へもつなぎます。</p>
</div>
<nav class="tabs" aria-label="カテゴリ"><a href="#basics" aria-current="true">売る前の基本</a><a href="#docs">手続き・書類</a><a href="#genre">車のジャンル別</a><a href="#area">都道府県別</a></nav>

<h2 id="basics" style="font-size:20px">売る前の基本</h2>
<div class="list">
<a class="post" href="${BASE}/takaku-uru"><b>車を高く売る方法は？相場の調べ方と、査定額が変わる理由</b><small>ネットで売値の目安を調べる方法と、走行距離・修復歴・状態で査定額が変わる理由、売る前の準備をまとめました。</small></a>
<div class="post mockpost"><b>車検前に売るか迷ったら（準備中）</b><small>記事の枠のサンプルです</small></div>
</div>

${cardCta('記事を読む前に、査定額を知っておく', '7つ選ぶだけ・約1分。お名前・電話番号は不要です。')}

<h2 id="docs" style="font-size:20px">手続き・書類</h2>
<div class="list"><div class="post mockpost"><b>名義変更の流れ（準備中）</b><small>記事の枠のサンプルです</small></div><div class="post mockpost"><b>ローンが残っている車を売るとき（準備中）</b><small>記事の枠のサンプルです</small></div></div>

<h2 id="genre" style="font-size:20px">車のジャンル別</h2>
${genreLinks()}

<h2 id="area" style="font-size:20px">都道府県別</h2>
<p style="font-size:14px;color:var(--muted)">地域ごとの情報（査定の受け方・多いご相談・手続きの窓口）を確認できた県から順に公開します。</p>
${regions.map((r) => `<h3 style="font-size:15px;margin:14px 0 4px">${r.name}</h3><div class="links">${r.prefs.map((p) => (p.href ? `<a href="${p.href}">${p.label}（型のサンプル）</a>` : `<span>${p.label}（準備中）</span>`)).join('')}</div>`).join('')}
${endCta}`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, description: desc, url: `${KAITORI_ORIGIN}${path}` },
    crumbLd([{ name: 'BUYMO 車買取', path: '/' }, { name: title, path }]),
  ];
  return shell({ title: `${title}｜査定のポイント・手続き・地域別｜BUYMO 車買取`, description: desc, path, main, side: sideCta(), jsonld });
}

export function blogMockHtml(page: BlogMockPage): string {
  if (page === 'takaku-uru') return pillarPage();
  if (page === 'area-fukushima') return areaPage();
  return indexPage();
}

