import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BLOG_MOCK_PAGES, blogMockHtml } from '../lib/kaitori-blog-mock';
import { kaitoriSitemapUrls } from '../lib/kaitori-sitemap';

const text = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ');

test('買取ブログのモック：すべて noindex・モック表示つき・canonical なし', () => {
  for (const p of BLOG_MOCK_PAGES) {
    const html = blogMockHtml(p);
    assert.match(html, /<meta name="robots" content="noindex, nofollow" \/>/, p);
    assert.match(html, /data-mock-notice/, p);
    assert.doesNotMatch(html, /rel="canonical"/, p);
  }
});

test('買取ブログのモック：金額・言い切り・「AI」「本部」を使わない', () => {
  for (const p of BLOG_MOCK_PAGES) {
    const t = text(blogMockHtml(p));
    assert.doesNotMatch(t, /[0-9０-９,，]+\s*(円|万円)|¥|￥/, `${p}: 金額`);
    assert.doesNotMatch(t, /必ず高く|絶対|最高額|業界一|No\.?1|高価買取保証/, `${p}: 言い切り`);
    assert.doesNotMatch(t, /AI|ＡＩ/, `${p}: AI`);
    assert.doesNotMatch(t, /本部/, `${p}: 本部`);
  }
});

test('買取ブログのモック：導線（無料査定・チャット・LINE・BUYMO Direct）がそろっている', () => {
  const html = blogMockHtml('takaku-uru');
  assert.match(html, /data-cta="lead"/);
  assert.match(html, /data-cta="mid"/);
  assert.match(html, /data-cta="direct"/);
  assert.match(html, /data-cta="end"/);
  assert.match(html, /class="bar"/);
  assert.match(html, /data-chat/);
  assert.match(html, /https:\/\/lin\.ee\/XgqhlBu/);
  assert.match(html, /tel:\+815017215674/);
  assert.match(html, /https:\/\/buymo\.me\/sell/);
});

test('買取ブログのモック：記事に Article・BreadcrumbList・FAQPage、FAQ は本文と一致', () => {
  const html = blogMockHtml('takaku-uru');
  const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const types = lds.map((j) => j['@type']);
  assert.deepEqual(types.sort(), ['Article', 'BreadcrumbList', 'FAQPage']);
  const faq = lds.find((j) => j['@type'] === 'FAQPage');
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`), q.name);
});

test('都道府県ページの型：地域データは〔要確認〕枠のまま、作り話の傾向・全域対応を書かない', () => {
  const html = blogMockHtml('area-fukushima');
  assert.ok((html.match(/class="todo"/g) ?? []).length >= 5);
  assert.doesNotMatch(text(html), /全域対応|全国どこでも/);
  assert.doesNotMatch(html, /"@type":"(AutoDealer|LocalBusiness)"/);
});

test('買取ブログのモック：サイトマップ・LP・ナビに載せていない', () => {
  const urls = kaitoriSitemapUrls([]).map((u) => u.loc).join('\n');
  assert.doesNotMatch(urls, /kaitori-blog-mock/);
  const lp = fs.readFileSync(path.join(__dirname, '..', 'public/lp/kaitori/index.html'), 'utf8');
  assert.doesNotMatch(lp, /kaitori-blog-mock/);
});

test('買取ブログのモック：BUYMO Direct への案内は記事の「売り方の比較」欄だけ（メニューには出さない）', () => {
  const art = blogMockHtml('takaku-uru');
  const links = [...art.matchAll(/<a [^>]*href="https:\/\/buymo\.me\/sell"/g)];
  assert.equal(links.length, 1, '記事内の Direct リンクは1つ');
  const box = art.slice(art.indexOf('data-cta="direct"'));
  assert.ok(box.indexOf('https://buymo.me/sell') > 0 && box.indexOf('https://buymo.me/sell') < box.indexOf('</div>'), 'Direct リンクは比較欄の中');
  assert.ok(art.indexOf('id="urikata"') < art.indexOf('data-cta="direct"'), '比較欄は「売り方を比べて選ぶ」の中');
  for (const p of BLOG_MOCK_PAGES) {
    const html = blogMockHtml(p);
    const drawer = html.slice(html.indexOf('id="drawer"'), html.indexOf('drawer-ft'));
    assert.doesNotMatch(drawer, /BUYMO Direct|buymo\.me\/sell/, `${p}: メニューに Direct`);
  }
});

test('ブログ一覧：kaitori.buymo.me と buymo.me の役割分担を図で出す', () => {
  const html = blogMockHtml('index');
  assert.match(html, /data-role-map/);
  for (const w of ['kaitori.buymo.me', 'buymo.me', '買取LP', 'ジャンル別LP', '都道府県ページ', '無料査定', 'BUYMO Direct 車両検索', '出品']) assert.ok(html.includes(w), w);
});

test('都道府県ページ：/area/福島県 で、5つのリンクブロックにリンク先の想定を出す', () => {
  const html = blogMockHtml('area-fukushima');
  assert.ok(html.includes('kaitori.buymo.me/area/福島県'), '表示上の予定URL');
  for (const h of ['satei', 'genre', 'blog', 'near', 'direct-stock']) {
    const i = html.indexOf(`data-hub="${h}"`);
    assert.ok(i > 0, h);
    assert.ok(html.slice(i, html.indexOf('</div>\n', html.indexOf('class="to"', i)) + 1).includes('リンク先の想定'), `${h} にリンク先の想定`);
  }
  assert.ok(html.includes(`https://buymo.me/listings?pref=${encodeURIComponent('福島県')}`), 'Direct の福島県在庫');
  assert.ok(html.includes('https://lin.ee/XgqhlBu') && html.includes('data-chat'));
  assert.ok(!html.includes('data-cta="direct"'), '県ページには「出品」の案内を置かない（在庫への導線だけ）');
  assert.ok(html.includes(encodeURI('/area/福島県')), 'JSON-LD の URL はエンコード');
});

test('旧記事（ucars archives/113）の移植：要点を引き継ぎ、旧ブランド・言い切りを残さない', async () => {
  const { TAKAKU_URU_IMAGES } = await import('../lib/kaitori-blog-images');
  const html = blogMockHtml('takaku-uru');
  const t = text(html);
  for (const w of ['ネットの査定', '1年1万キロ程度', '修復歴なし', '骨格', '目安より高くなる']) assert.ok(t.includes(w), w);
  // カーメルの名前は移植メモ（モック用）の旧記事タイトルにだけ出る
  const outsideNote = html.replace(/<div class="todo" data-migration>[\s\S]*?<\/div>/, '');
  assert.doesNotMatch(outsideNote, /カーメル|carmelonline/i, '本文にカーメル・旧ドメイン');
  for (const m of html.matchAll(/href="tel:([^"]+)"/g)) assert.equal(m[1], '+815017215674', '電話は BUYMO の番号だけ');
  assert.doesNotMatch(t, /間違いなく|必ず上がる|確実に高/);
  // 質問形の見出し（FAQ 以外の H2 はすべて「？」で終わる）
  const article = html.slice(html.indexOf('<article>'), html.indexOf('</article>'));
  const h2s = [...article.matchAll(/<h2 id="(\w+)">([^<]+)<\/h2>/g)].filter((m) => m[1] !== 'faq');
  assert.ok(h2s.length >= 10);
  for (const m of h2s) assert.match(m[2], /？$/, m[2]);
  // 内部リンク：都道府県ページ・ジャンル別LP
  assert.ok(html.includes('/api/kaitori-blog-mock/area-fukushima'));
  for (const g of ['/jiko', '/shaken-gire', '/tasoukou', '/kei']) assert.ok(html.includes(`/lp/kaitori${g}"`), g);
  // 画像枠：すべての画像に枠と代替テキスト
  assert.equal(TAKAKU_URU_IMAGES.length, 7);
  for (const i of TAKAKU_URU_IMAGES) {
    assert.ok(html.includes(`data-img="${i.key}"`), i.key);
    assert.ok(i.alt.length > 8 && /\.webp$/.test(i.file), i.key);
    if (i.provided) {
      // 提供画像は差し込み済み：枠ではなく画像、縦横比のまま、代替テキストつき
      assert.ok(fs.existsSync(path.join(__dirname, '..', 'public/images/kaitori/blog', i.file)), i.file);
      assert.ok(html.includes(`<img src="/images/kaitori/blog/${i.file}" alt="${i.alt}" width="${i.w}" height="${i.h}"`), `${i.key} が画像で表示`);
    } else {
      assert.ok(i.w === 1600 && i.h === 900);
      assert.match(i.prompt, /no logos/);
    }
  }
  // 提供画像は記事の順番どおり（1枚目：先頭、2枚目：状態の確認、3枚目：比較・相談）
  const order = ['takaku-uru-hero.webp', 'takaku-uru-inspection.webp', 'takaku-uru-consult.webp'].map((f) => html.indexOf(`<img src="/images/kaitori/blog/${f}"`));
  assert.ok(order[0] > 0 && order[0] < order[1] && order[1] < order[2], '提供画像の順番');
  assert.ok(html.indexOf('takaku-uru-consult.webp') > html.indexOf('id="urikata"') && html.indexOf('takaku-uru-consult.webp') < html.indexOf('data-cta="direct"'));
  assert.match(html, /\.fig img\{[^}]*height:auto/);
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const art = ld.find((j) => j['@type'] === 'Article');
  assert.match(art.image[0], /\/images\/kaitori\/blog\/takaku-uru-hero\.webp$/);
});
