import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GET as llms } from '../app/llms.txt/route';
import { PUBLIC_PAGES } from '../lib/public-pages';
import { OPERATOR } from '../lib/operator';
import { PHONE_INTL } from '../lib/contact';
import { SITE_BASE, faqPageJsonLd } from '../lib/seo';
import { siteGraphJsonLd } from '../lib/site-graph';
import { HOST, KEY, buildPayload, onlyOwnHost, urlsFromSitemap } from '../scripts/indexnow.mjs';

const ROOT = path.join(__dirname, '..');

test('IndexNow：public のキーファイルとスクリプトのキーが同じ', () => {
  assert.match(KEY, /^[a-f0-9]{32}$/);
  assert.equal(fs.readFileSync(path.join(ROOT, 'public', `${KEY}.txt`), 'utf8'), KEY);
  assert.equal(`https://${HOST}`, SITE_BASE);
  assert.equal(buildPayload(['x']).keyLocation, `${SITE_BASE}/${KEY}.txt`);
});

test('IndexNow：ホストごとに、そのホストの URL だけを重複なしで送る', () => {
  const xml = '<urlset><url><loc>https://buymo.me</loc></url><url><loc>https://buymo.me/</loc></url><url><loc> https://buymo.me/a?x=1&amp;y=2 </loc></url><url><loc>https://kaitori.buymo.me/</loc></url></urlset>';
  assert.deepEqual(urlsFromSitemap(xml), ['https://buymo.me/', 'https://buymo.me/a?x=1&y=2']);
  assert.deepEqual(urlsFromSitemap(xml, 'kaitori.buymo.me'), ['https://kaitori.buymo.me/']);
  assert.equal(buildPayload(['x'], 'kaitori.buymo.me').keyLocation, `https://kaitori.buymo.me/${KEY}.txt`);
  assert.deepEqual(onlyOwnHost(['/fc', 'https://example.com/']), ['https://buymo.me/fc']);
});

test('IndexNow：ワークフローは手動実行だけ', () => {
  const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/indexnow.yml'), 'utf8');
  assert.match(yml, /workflow_dispatch:/);
  assert.doesNotMatch(yml, /^\s*(push|pull_request|schedule|workflow_run):/m);
});

test('構造化データ：@id の重複が無く、参照先がすべて同じ @graph にある', () => {
  const graph = siteGraphJsonLd()['@graph'] as Record<string, unknown>[];
  const ids = graph.map((n) => n['@id'] as string);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(graph.map((n) => n['@type']), ['Organization', 'AutoDealer', 'WebSite']);
  const refs = [...JSON.stringify(graph).matchAll(/\{"@id":"([^"]+)"\}/g)].map((m) => m[1]);
  assert.ok(refs.length >= 3);
  for (const r of refs) assert.ok(ids.includes(r), r);
  const faq = faqPageJsonLd([{ q: 'Q', a: 'A' }], `${SITE_BASE}/questions`) as unknown as { isPartOf: { '@id': string }; publisher: { '@id': string } };
  assert.ok(ids.includes(faq.isPartOf['@id']) && ids.includes(faq.publisher['@id']));
  for (const n of graph.slice(0, 2)) {
    assert.equal(n.telephone, PHONE_INTL);
    const a = n.address as Record<string, string>;
    assert.equal(`〒${a.postalCode} ${a.addressRegion}${a.addressLocality}${a.streetAddress}`, OPERATOR.address);
  }
});

test('固定ページ一覧：ページが実在し、llms.txt の URL はサイトマップにもある', async () => {
  const paths = PUBLIC_PAGES.map((p) => p.path);
  assert.equal(new Set(paths).size, paths.length);
  for (const p of paths) assert.ok(fs.existsSync(path.join(ROOT, 'app', p, 'page.tsx')), p || '/');
  const linked = [...(await llms().text()).matchAll(/\]\(https:\/\/buymo\.me([^)]*)\)/g)].map((m) => m[1].replace(/^\/$/, ''));
  assert.ok(linked.length > 20);
  const loginOnly = ['/loan/apply']; // ログインへ転送されるのでサイトマップには載せない
  for (const l of linked) assert.ok(paths.includes(l) || loginOnly.includes(l), l);
});
