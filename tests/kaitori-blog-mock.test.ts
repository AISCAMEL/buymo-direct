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
