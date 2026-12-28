import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import nextConfig from '../next.config';
import { buildAll, contentHash } from '../scripts/build-kaitori-lp';
import { AREA_PATHS, KAITORI_AREAS } from '../lib/kaitori-areas';
import { AREA_CONTENT } from '../lib/kaitori-areas-content';
import { KAITORI_ORIGIN, LP_PAGE_PATHS, PUBLISHED_GENRES, genreLabel } from '../lib/kaitori-genres';
import { kaitoriSitemapUrls, kaitoriSitemapXml } from '../lib/kaitori-sitemap';
import { columnIndexHtml } from '../lib/marketing/column-page';

const ROOT = path.resolve(__dirname, '..');
const LP = path.join(ROOT, 'public/lp/kaitori');
const files = buildAll(fs.readFileSync(path.join(LP, 'index.html'), 'utf8'));
const pageOf = (p: string) => files[path.join(LP, p, 'index.html')];
const allPages = ['', ...LP_PAGE_PATHS];

test('サイトマップ：検索に載せる全ページがあり、正規URLと一致する（書き漏れ・余分なし）', () => {
  // 生成されるページ（＝公開される HTML）と、サイトマップの URL が過不足なく同じ
  const built = Object.keys(files).filter((f) => f.endsWith('.html')).map((f) => path.relative(LP, path.dirname(f)));
  assert.deepEqual([...built].sort(), [...allPages].sort());
  const locs = kaitoriSitemapUrls([]).map((u) => u.loc);
  const canon = allPages.map((p) => pageOf(p).match(/<link rel="canonical" href="([^"]+)"/)![1]);
  assert.deepEqual([...locs].sort(), [...canon].sort());
  for (const p of allPages) assert.ok(!/<meta name="robots"/.test(pageOf(p)), `/${p}: robots の指定がある`);
  // 静的な控え（public/lp/kaitori/sitemap.xml）も同じ関数から作る
  assert.equal(fs.readFileSync(path.join(LP, 'sitemap.xml'), 'utf8'), kaitoriSitemapXml([]));
});

test('サイトマップの更新日：文面が変わると変わり、リンク一覧だけの変更では変わらない', () => {
  const html = pageOf('area/iwaki');
  const h = contentHash(html);
  assert.notEqual(contentHash(html.replace('四倉町が本店のBUYMO', '四倉町の本店のBUYMO')), h);
  assert.equal(contentHash(html.replace('郡山市・須賀川市・田村市・石川郡など', '郡山市など')), h);
});

test('robots.txt：Sitemap の行があり、kaitori.buymo.me で配信される', async () => {
  const body = fs.readFileSync(path.join(LP, 'robots.txt'), 'utf8');
  assert.match(body, /^Sitemap: https:\/\/kaitori\.buymo\.me\/sitemap\.xml$/m);
  assert.match(body, /^Allow: \/$/m);
  assert.ok(!/^Disallow: \/\s*$/m.test(body), '全体を拒否している');
  const before = (await nextConfig.rewrites!() as { beforeFiles: { source: string; destination: string; has?: { value?: string }[] }[] }).beforeFiles;
  const to = (source: string) => before.find((r) => r.source === source && r.has?.[0]?.value === 'kaitori.buymo.me')?.destination;
  assert.equal(to('/robots.txt'), '/lp/kaitori/robots.txt');
  assert.equal(to('/sitemap.xml'), '/api/kaitori-sitemap');
  // npm run build（CI・本番のデプロイ）の最初に、生成ファイルが最新かを確かめている
  assert.match(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts.build, /^node --import tsx scripts\/build-kaitori-lp\.ts --check && /);
});

test('全ページのページ内リンク：行き先がすべて実在し、どのページにもトップからたどれる', () => {
  const ok = new Set(['/', '/column', ...LP_PAGE_PATHS.map((p) => `/${p}`)]);
  for (const p of allPages) {
    for (const [, href] of pageOf(p).matchAll(/<a [^>]*href="(\/[^"#]*)"/g)) assert.ok(ok.has(href), `/${p || ''} → ${href}`);
  }
  for (const p of LP_PAGE_PATHS) {
    assert.ok(pageOf('').includes(`href="/${p}"`), `トップから /${p} へのリンクが無い`);
    assert.ok(pageOf(p).includes('href="/area"'), `/${p} から対応エリアへのリンクが無い`);
  }
});

test('地域ページ：表示の設定・転送・申込の地域名', async () => {
  const before = (await nextConfig.rewrites!() as { beforeFiles: { source: string; destination: string; has?: { value?: string }[] }[] }).beforeFiles;
  const rule = before.find((r) => r.source.startsWith('/area/:area('))!;
  assert.equal(rule.has?.[0]?.value, 'kaitori.buymo.me');
  assert.equal(rule.destination, '/lp/kaitori/area/:area/index.html');
  for (const a of KAITORI_AREAS) {
    assert.ok(rule.source.includes(a.slug));
    assert.equal(genreLabel(`area/${a.slug}`), a.label);
    assert.ok(pageOf(`area/${a.slug}`).includes(`window.LP_GENRE={"slug":"area/${a.slug}"`));
  }
  assert.ok(before.some((r) => r.source === '/area' && r.has?.[0]?.value === 'kaitori.buymo.me'));
  assert.equal(genreLabel('area/tokyo'), null);
  assert.equal(AREA_PATHS.length, KAITORI_AREAS.length + 1);
});

test('地域ページ：福島県の59市町村が、もれなく1つの地域だけに入っている（対応外の地域を書かない）', () => {
  const all = KAITORI_AREAS.flatMap((a) => AREA_CONTENT[a.slug].towns);
  assert.equal(all.length, 59);
  assert.equal(new Set(all).size, 59);
  for (const a of KAITORI_AREAS) {
    const c = AREA_CONTENT[a.slug];
    const inTable = c.plates.flatMap((r) => r.towns.replace(' 全域', '').split('・'));
    assert.deepEqual([...inTable].sort(), [...c.towns].sort(), `${a.slug}: ナンバーの表と対応する市町村`);
  }
});

test('地域ページ：文面がほかの地域と重ならず、本店がいわき市だと分かる', () => {
  const sentences = new Map<string, string>();
  for (const a of KAITORI_AREAS) {
    const c = AREA_CONTENT[a.slug];
    const text = [c.lead, c.townsLead, c.platesNote, c.pointsLead, ...c.points.flatMap((p) => [p.title, p.text]), c.article.html.replace(/<[^>]+>/g, '\n'), ...c.faqs.flatMap((f) => [f.q, f.a])].join('\n');
    assert.ok(text.replace(/\s/g, '').length >= 1500, `${a.slug}: 固有の本文が短い（${text.length}字）`);
    assert.ok(c.faqs.length >= 4, `${a.slug}: 地域固有のFAQ`);
    for (const s of text.split(/[。\n]/).map((x) => x.trim()).filter((x) => x.length >= 25)) {
      assert.ok(!sentences.has(s) || sentences.get(s) === a.slug, `「${s}」が ${sentences.get(s)} と ${a.slug} の両方にある`);
      sentences.set(s, a.slug);
    }
    assert.ok(pageOf(`area/${a.slug}`).includes('いわき市四倉町'), a.slug);
    const lds = [...pageOf(`area/${a.slug}`).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    assert.deepEqual(lds.find((x) => x['@type'] === 'Service').areaServed.map((x: { name: string }) => x.name), c.towns);
    for (const q of lds.find((x) => x['@type'] === 'FAQPage').mainEntity) assert.ok(pageOf(`area/${a.slug}`).includes(`<summary>${q.name}</summary>`));
  }
});

test('表示速度：フォントは表示を止めない・1画面目の写真は軽い形式で先読みし、画像ファイルがある', () => {
  for (const p of allPages) {
    const html = pageOf(p);
    for (const [tag] of html.replace(/<noscript>[\s\S]*?<\/noscript>/g, '').matchAll(/<link rel="stylesheet"[^>]*>/g)) assert.match(tag, /media="print" onload=/, `/${p}: 表示を止めるCSS ${tag}`);
    const preloads = [...html.matchAll(/<link rel="preload" as="image" type="image\/avif" imagesrcset="([^"]+)"[^>]*fetchpriority="high"/g)].map((m) => m[1]);
    assert.equal(preloads.length, p === '' ? 2 : 1, `/${p}: 先読み`);
    for (const set of preloads) {
      // 先読みと実際に表示する画像の指定が同じ（違うと二重に読み込む）
      assert.ok(html.includes(`srcset="${set}" sizes=`), `/${p}: 先読みと表示の画像が違う`);
      for (const f of set.split(', ').map((x) => x.split(' ')[0])) assert.ok(fs.existsSync(path.join(ROOT, 'public', f)), f);
    }
    assert.ok(!html.includes('/brand/buymo-logo.png'), `/${p}: 重いロゴ`);
  }
  assert.ok(PUBLISHED_GENRES.length > 0);
});

test('コラム一覧：記事が無い間は noindex、記事があれば検索に出す', () => {
  assert.match(columnIndexHtml([]), /<meta name="robots" content="noindex,follow"/);
  const one = [{ payload: { slug: 'x', title: '記事', meta: '説明' }, published_at: '2026-12-20T00:00:00Z' }] as unknown as Parameters<typeof columnIndexHtml>[0];
  assert.ok(!columnIndexHtml(one).includes('name="robots"'));
});
