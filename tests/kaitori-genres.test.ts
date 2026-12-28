import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nextConfig from '../next.config';
import path from 'node:path';
import { buildAll } from '../scripts/build-kaitori-lp';
import { HAISHA_LP_PUBLISHED, KAITORI_GENRES, PUBLISHED_GENRES, genreLabel } from '../lib/kaitori-genres';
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

test('公開版：サンプルの事例・声・キャンペーン・コラム・相場表を出さない／noindex なし／未公開の廃車LPへリンクしない', () => {
  for (const [file, html] of pages) {
    assert.ok(!html.includes('表示サンプル') && !html.includes('表示イメージ'), `${file}: サンプル表記が残っています`);
    assert.ok(!/<meta name="robots" content="noindex"/.test(html), `${file}: noindex が残っています`);
    assert.ok(!/id="(voice)"/.test(html) && !html.includes('class="campaign"') && !html.includes('COLUMN'), `${file}: 声・キャンペーン・コラム`);
    if (!HAISHA_LP_PUBLISHED) assert.ok(!html.includes('href="https://haisha.buymo.me"'), `${file}: 未公開の廃車LPへのリンク`);
  }
  for (const g of PUBLISHED_GENRES) {
    const c = GENRE_CONTENT[g.slug];
    const html = files[path.resolve(__dirname, `../public/lp/kaitori/${g.slug}/index.html`)];
    assert.equal(html.includes('id="souba"'), !c.market.sample, `${g.slug}: 相場の目安`);
    assert.equal(html.includes('id="jirei"'), !c.deals.sample, `${g.slug}: 買取事例`);
  }
});

test('ジャンル名の変換（申込API用）', () => {
  assert.equal(genreLabel('kei'), '軽自動車');
  assert.equal(genreLabel('nope'), null);
  assert.equal(genreLabel(undefined), null);
  assert.equal(new Set(KAITORI_GENRES.map((g) => g.slug)).size, KAITORI_GENRES.length);
});

test('車種カタログ：重複なし・年の範囲が正しい・価格表の区分がある・LPに埋め込まれている', async () => {
  const { CAR_CATALOG, yearOptions, priceKeyOf, isCatalogModel, normalizeSearch } = await import('../lib/car-catalog');
  const names = new Set<string>();
  for (const mk of CAR_CATALOG) {
    assert.ok(!names.has(mk.n), `メーカー重複 ${mk.n}`); names.add(mk.n);
    assert.ok(['トヨタ', 'レクサス', '日産', 'ホンダ', 'マツダ', 'スバル', 'スズキ', 'ダイハツ', '三菱', '輸入車', 'その他'].includes(mk.p), `${mk.n} の価格表の区分`);
    assert.equal(mk.p === '輸入車', mk.o === 'i', `${mk.n} の国産／輸入と区分`);
    const seen = new Set<string>();
    for (const r of mk.m) {
      assert.ok(!seen.has(r[0]), `${mk.n} ${r[0]} が重複`); seen.add(r[0]);
      assert.ok(r[1] >= 1950 && (r[2] === 0 || r[2] >= r[1]), `${mk.n} ${r[0]} の年`);
      assert.match(r[3], /^[kcswmupvte]+$/, `${mk.n} ${r[0]} の種類`);
    }
  }
  assert.equal(priceKeyOf('BMW'), '輸入車');
  assert.equal(priceKeyOf('いすゞ'), 'その他');
  assert.ok(isCatalogModel('トヨタ', 'プリウス'));
  assert.ok(!isCatalogModel('トヨタ', 'スカイライン'));
  const ys = yearOptions(['C-HR', 2016, 2023, 'u'], 2026);
  assert.equal(ys[0].y, 2023); assert.equal(ys[ys.length - 1].y, 2016);
  assert.equal(normalizeSearch('ぷりうす'), normalizeSearch('プリウス'));
  const html = fs.readFileSync(MASTER, 'utf8');
  assert.ok(html.includes('window.BUYMO_CARS='), 'マスターに車種カタログ');
  for (const g of PUBLISHED_GENRES) assert.ok(files[path.resolve(__dirname, `../public/lp/kaitori/${g.slug}/index.html`)].includes('window.BUYMO_CARS='), `${g.slug} に車種カタログ`);
});

test('廃車LP（haisha.buymo.me）：サンプル表記・noindex・「AI」「本部」がない／電話・LINE・正規URL・OGP', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../public/lp/haisha/index.html'), 'utf8');
  const visible = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
  assert.ok(!visible.includes('サンプル') && !/<meta name="robots" content="noindex"/.test(html));
  assert.ok(!/(^|[^A-Za-z])AI([^A-Za-z]|$)/.test(visible) && !visible.includes('本部'));
  assert.ok(html.includes('tel:+815017215674') && html.includes('https://lin.ee/XgqhlBu'));
  assert.ok(html.includes('<link rel="canonical" href="https://haisha.buymo.me/" />') && html.includes('og:image'));
  assert.ok(fs.existsSync(path.resolve(__dirname, '../public/lp/haisha/img/og.jpg')));
});

test('buymo.me/lp/kaitori は kaitori.buymo.me の同じページへ転送する（ページ内の /kei・/column などが404にならない）', async () => {
  const rules = (await nextConfig.redirects!()).filter((r) => r.source.startsWith('/lp/kaitori'));
  for (const host of ['buymo.me', 'www.buymo.me']) {
    const mine = rules.filter((r) => (r.has ?? []).some((h) => h.type === 'host' && h.value === host));
    assert.equal(mine.find((r) => r.source === '/lp/kaitori')?.destination, 'https://kaitori.buymo.me/');
    const page = mine.find((r) => r.source.startsWith('/lp/kaitori/:page('));
    assert.equal(page?.destination, 'https://kaitori.buymo.me/:page');
    for (const g of PUBLISHED_GENRES) assert.ok(page!.source.includes(g.slug), `${g.slug} が転送の対象に無い`);
    assert.ok(page!.source.includes('column'));
  }
  // kaitori.buymo.me 自身では転送しない（ループしない）。画像（/lp/kaitori/img）も対象にしない
  assert.ok(rules.every((r) => (r.has ?? []).some((h) => h.type === 'host' && h.value !== 'kaitori.buymo.me')));
  assert.ok(rules.every((r) => !r.source.includes('img')));
});

test('先に出す車種名（preferModels）は車種カタログにある・軽トラのページに入っている', async () => {
  const { CAR_CATALOG } = await import('../lib/car-catalog');
  const names = new Set(CAR_CATALOG.flatMap((mk) => mk.m.map((r) => r[0])));
  for (const c of Object.values(GENRE_CONTENT)) for (const n of c.preferModels ?? []) assert.ok(names.has(n), `${c.slug}: ${n} がカタログに無い`);
  assert.equal(genreLabel('keitora'), '軽トラ');
  for (const s of ['truck', 'kyusha']) assert.ok(files[path.resolve(__dirname, `../public/lp/kaitori/${s}/index.html`)].includes(GENRE_CONTENT[s].cardNote!), `${s}: 査定カードの注意書き`);
  assert.ok(files[path.resolve(__dirname, '../public/lp/kaitori/keitora/index.html')].includes('"preferModels":["ハイゼットトラック"'));
});

test('ジャンルのURLがログイン必須のパスと重ならない（重なるとページの代わりにログイン画面が出る）', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../lib/supabase/middleware.ts'), 'utf8');
  const list = src.match(/protectedPaths = \[([^\]]+)\]/)?.[1];
  assert.ok(list, 'protectedPaths が見つからない');
  const guarded = [...list!.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(guarded.includes('/loan'));
  for (const g of PUBLISHED_GENRES) for (const p of guarded) assert.ok(!(`/${g.slug}` === p || `/${g.slug}`.startsWith(`${p}/`)), `/${g.slug} は ${p} と重なる`);
});
