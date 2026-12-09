import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildAll } from '../scripts/build-kaitori-lp';
import { KAITORI_GENRES, PUBLISHED_GENRES, genreLabel } from '../lib/kaitori-genres';
import { GENRE_CONTENT } from '../lib/kaitori-genres-content';

const MASTER = path.resolve(__dirname, '../public/lp/kaitori/index.html');
const files = buildAll(fs.readFileSync(MASTER, 'utf8'));
const pages = Object.entries(files).filter(([f]) => f.endsWith('.html'));

test('生成ファイルが最新（npm run build:kaitori-lp 済み）', () => {
  for (const [file, body] of Object.entries(files)) {
    assert.ok(fs.existsSync(file), `${file} がありません`);
    assert.equal(fs.readFileSync(file, 'utf8'), body, `${path.basename(path.dirname(file))}/${path.basename(file)} が古いままです`);
  }
});

test('ページごとにタイトル・説明文・正規URL・h1が固有', () => {
  const pick = (re: RegExp, s: string) => (s.match(re) ?? [])[1];
  const seen = { title: new Set<string>(), desc: new Set<string>(), canon: new Set<string>(), h1: new Set<string>() };
  for (const [file, html] of pages) {
    const title = pick(/<title>([^<]+)<\/title>/, html)!;
    const desc = pick(/<meta name="description" content="([^"]+)"/, html)!;
    const canon = pick(/<link rel="canonical" href="([^"]+)"/, html)!;
    const h1s = html.match(/<h1[\s>][\s\S]*?<\/h1>/g) ?? [];
    assert.equal(h1s.length, 1, `${file}: h1 は1つだけ`);
    for (const [k, v] of [['title', title], ['desc', desc], ['canon', canon], ['h1', h1s[0]]] as const) {
      assert.ok(v, `${file}: ${k} がありません`);
      assert.ok(!seen[k].has(v), `${file}: ${k} が他のページと重複しています`);
      seen[k].add(v);
    }
    assert.ok(desc.length >= 80 && desc.length <= 160, `${file}: 説明文の長さ ${desc.length}`);
  }
});

test('ジャンル別ページの構造化データ（FAQ・パンくず）と表示内容が一致', () => {
  for (const g of PUBLISHED_GENRES) {
    const html = files[path.resolve(__dirname, `../public/lp/kaitori/${g.slug}/index.html`)];
    const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    const faq = lds.find((x) => x['@type'] === 'FAQPage');
    assert.ok(faq, `${g.slug}: FAQPage がありません`);
    for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`), `${g.slug}: FAQ「${q.name}」がページにありません`);
    assert.ok(lds.some((x) => x['@type'] === 'BreadcrumbList'), `${g.slug}: パンくずがありません`);
    assert.ok(html.includes(`window.LP_GENRE=`), `${g.slug}: 査定の設定がありません`);
  }
});

test('お客さま向けの文面に「AI」「本部」がない・電話とLINEが正しい・必要書類は上部に出さない', () => {
  for (const [file, html] of pages) {
    const visible = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
    assert.ok(!/(^|[^A-Za-z])AI([^A-Za-z]|$)/.test(visible), `${file}: 「AI」が含まれています`);
    assert.ok(!visible.includes('本部'), `${file}: お客さま向けの文面に「本部」が含まれています（「担当者」に）`);
    assert.ok(html.includes('tel:+815017215674') && html.includes('050-1721-5674'), `${file}: 電話番号`);
    assert.ok(html.includes('https://lin.ee/XgqhlBu'), `${file}: LINE`);
    assert.ok(/<section class="sec" id="docs" hidden>/.test(html), `${file}: 必要書類セクションは非表示のまま`);
    assert.ok(!/(\d)\1{3}-\d{4}/.test(visible.replace(/050-1721-5674/g, '')), `${file}: 架空の電話番号らしき表記`);
  }
});

test('サンプル表示の印：相場・事例がサンプルのうちは必ず印が付く', () => {
  for (const g of PUBLISHED_GENRES) {
    const c = GENRE_CONTENT[g.slug];
    const html = files[path.resolve(__dirname, `../public/lp/kaitori/${g.slug}/index.html`)];
    const n = (html.match(/<span class="sample">表示サンプル<\/span>/g) ?? []).length;
    assert.ok(n >= (c.market.sample ? 1 : 0) + (c.deals.sample ? 1 : 0), `${g.slug}: 表示サンプルの印が足りません`);
  }
});

test('ジャンル名の変換（申込API用）', () => {
  assert.equal(genreLabel('kei'), '軽自動車');
  assert.equal(genreLabel('nope'), null);
  assert.equal(genreLabel(undefined), null);
  assert.equal(new Set(KAITORI_GENRES.map((g) => g.slug)).size, KAITORI_GENRES.length);
});
