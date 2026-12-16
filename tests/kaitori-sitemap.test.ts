import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kaitoriSitemapUrls, kaitoriSitemapXml } from '../lib/kaitori-sitemap';
import { KAITORI_ORIGIN, PUBLISHED_GENRES } from '../lib/kaitori-genres';

test('記事が無い間は /column をサイトマップに載せない（トップとジャンル別は載る）', () => {
  const locs = kaitoriSitemapUrls([]).map((u) => u.loc);
  assert.equal(locs[0], `${KAITORI_ORIGIN}/`);
  for (const g of PUBLISHED_GENRES) assert.ok(locs.includes(`${KAITORI_ORIGIN}/${g.slug}`), g.slug);
  assert.ok(!locs.some((l) => l.includes('/column')), '/column が含まれている');
  assert.ok(!kaitoriSitemapXml([]).includes('/column'));
  assert.equal(new Set(locs).size, locs.length, '重複なし');
});

test('記事を公開すると /column と各記事が自動で戻る', () => {
  const cols = [
    { payload: { slug: 'kaitori-20261220-b' }, published_at: '2026-12-20T01:00:00Z', updated_at: '2026-12-21T01:00:00Z' },
    { payload: { slug: 'kaitori-20261214-a' }, published_at: '2026-12-14T01:00:00Z', updated_at: null },
  ];
  const urls = kaitoriSitemapUrls(cols);
  const col = urls.find((u) => u.loc === `${KAITORI_ORIGIN}/column`);
  assert.ok(col, '/column が無い');
  assert.equal(col!.lastmod, '2026-12-20');
  assert.deepEqual(urls.find((u) => u.loc.endsWith('/column/kaitori-20261220-b'))?.lastmod, '2026-12-21');
  assert.deepEqual(urls.find((u) => u.loc.endsWith('/column/kaitori-20261214-a'))?.lastmod, '2026-12-14');
  for (const u of urls) assert.match(u.lastmod, /^\d{4}-\d{2}-\d{2}$/);
});

test('slug の無い記事だけなら /column は載せない', () => {
  const locs = kaitoriSitemapUrls([{ payload: { slug: '' }, published_at: '2026-12-20T00:00:00Z' }]).map((u) => u.loc);
  assert.ok(!locs.some((l) => l.includes('/column')));
});
