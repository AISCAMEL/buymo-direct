import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import nextConfig from '../next.config';
import { buildAll } from '../scripts/build-kaitori-lp';
import {
  LEGACY_KAITORI_GONE, LEGACY_KAITORI_HOSTS, LEGACY_KAITORI_REDIRECTS, isLegacyKaitoriHost, kaitoriLivePages, legacyGoneHtml,
} from '../lib/kaitori-legacy';
import { KAITORI_ORIGIN } from '../lib/kaitori-genres';

const ROOT = path.resolve(__dirname, '..');
const MASTER = path.join(ROOT, 'public/lp/kaitori/index.html');
const files = buildAll(fs.readFileSync(MASTER, 'utf8'));
const ldOf = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]) as Record<string, unknown>);

test('旧→新：旧パスごとに1対1・転送先は実在する新ページ・重複なし', () => {
  const live = new Set(kaitoriLivePages());
  const froms = new Set<string>();
  for (const r of LEGACY_KAITORI_REDIRECTS) {
    assert.ok(r.from.startsWith('/'), r.from);
    assert.ok(!froms.has(r.from), `${r.from} が重複`);
    froms.add(r.from);
    assert.ok(r.to.startsWith(`${KAITORI_ORIGIN}/`), `${r.from}: 転送先は新ドメイン`);
    assert.ok(live.has(r.to), `${r.from} → ${r.to}: 新サイトに実在するページ`);
  }
  // 対応ページが無いもの（410）は、転送表と重ならない
  for (const g of LEGACY_KAITORI_GONE) assert.ok(!froms.has(g.path), `${g.path} は 410 と 301 の両方にある`);
  assert.equal(LEGACY_KAITORI_REDIRECTS.find((r) => r.from === '/')?.to, `${KAITORI_ORIGIN}/`);
});

test('旧→新：next.config の転送は旧ドメインだけ・301・最初に判定・チェーン／ループなし', async () => {
  const all = await nextConfig.redirects!();
  const legacyHosts = new Set<string>(LEGACY_KAITORI_HOSTS);
  const isLegacyRule = (r: (typeof all)[number]) => (r.has ?? []).some((h) => h.type === 'host' && legacyHosts.has(String(h.value)));
  const legacy = all.filter(isLegacyRule);
  assert.equal(legacy.length, LEGACY_KAITORI_REDIRECTS.length * LEGACY_KAITORI_HOSTS.length);
  // 旧ドメイン向けの転送がすべて先頭にある（ほかの転送より先に判定される）
  assert.ok(all.slice(0, legacy.length).every(isLegacyRule));
  for (const r of legacy) {
    assert.equal((r as { statusCode?: number }).statusCode, 301, `${r.source} は 301`);
    assert.ok(!('permanent' in r), '308 にならないよう permanent は使わない');
    // 転送先は別ホスト（新ドメイン）の絶対URL → 旧ドメインの中で転送が続かない
    const to = new URL(r.destination);
    assert.equal(to.origin, KAITORI_ORIGIN);
    assert.ok(!legacyHosts.has(to.host));
    // 転送先のパスが、新ドメイン側の転送の対象になっていない（チェーンにならない）
    const newHostRules = all.filter((x) => (x.has ?? []).some((h) => h.type === 'host' && h.value === to.host));
    assert.ok(!newHostRules.some((x) => x.source === to.pathname), `${r.destination} がさらに転送される`);
  }
  // ほかの転送は旧ドメインでは働かない
  for (const r of all.filter((x) => !isLegacyRule(x))) {
    const missing = (r.missing ?? []).filter((m) => m.type === 'host').map((m) => m.value);
    for (const h of LEGACY_KAITORI_HOSTS) assert.ok(missing.includes(h), `${r.source}: 旧ドメインを除外していない`);
  }
});

test('旧→新：対応表に無い旧パスは 410 の案内ページ（トップへは送らない）', () => {
  assert.ok(isLegacyKaitoriHost('kaitori.carmelonline.jp'));
  assert.ok(isLegacyKaitoriHost('KAITORI.carmelonline.jp:443'));
  assert.ok(!isLegacyKaitoriHost('kaitori.buymo.me'));
  assert.ok(!isLegacyKaitoriHost('carmelonline.jp'));
  const html = legacyGoneHtml('/archives/<script>');
  assert.match(html, /noindex/);
  assert.match(html, new RegExp(`${KAITORI_ORIGIN}/`));
  assert.ok(!html.includes('<script>'), 'パスはエスケープする');
  assert.ok(LEGACY_KAITORI_GONE.some((g) => g.path === '/archives/109'));
});

test('WebSite 構造化データ：トップに1つだけ・指定どおり・他の構造化データと矛盾しない', () => {
  const top = files[MASTER];
  const ld = ldOf(top);
  const sites = ld.filter((j) => j['@type'] === 'WebSite');
  assert.equal(sites.length, 1);
  assert.equal(sites[0].name, 'BUYMO 車買取');
  assert.equal(sites[0].alternateName, 'BUYMO');
  assert.equal(sites[0].url, 'https://kaitori.buymo.me/');
  // 正規URL・og:url・og:site_name・Service の名前とそろっている
  assert.match(top, /<link rel="canonical" href="https:\/\/kaitori\.buymo\.me\/" \/>/);
  assert.match(top, /<meta property="og:url" content="https:\/\/kaitori\.buymo\.me\/" \/>/);
  assert.match(top, /<meta property="og:site_name" content="BUYMO 車買取" \/>/);
  const service = ld.find((j) => j['@type'] === 'Service')!;
  assert.equal(service.name, sites[0].name);
  assert.equal(service.url, sites[0].url);
  // ジャンル別ページには置かない（サイトの情報はトップの1つだけ）
  for (const [file, html] of Object.entries(files)) {
    if (file === MASTER || !file.endsWith('.html')) continue;
    assert.equal(ldOf(html).filter((j) => j['@type'] === 'WebSite').length, 0, file);
  }
});

test('旧表記の残存チェック：買取LP・サイトマップ・robots・コラム生成に旧ブランド／旧ドメインが無い', () => {
  const OLD = /カーメル|carmelonline|Carmel/i;
  const targets = [
    ...Object.keys(files),
    path.join(ROOT, 'public/lp/kaitori/index.html'),
    path.join(ROOT, 'lib/kaitori-genres-content.ts'),
    path.join(ROOT, 'lib/marketing/column-page.ts'),
    path.join(ROOT, 'app/api/kaitori-sitemap/route.ts'),
    path.join(ROOT, 'app/api/kaitori-column/route.ts'),
    path.join(ROOT, 'app/api/kaitori-column/[slug]/route.ts'),
  ];
  for (const f of targets) {
    const body = files[f] ?? fs.readFileSync(f, 'utf8');
    const m = body.match(OLD);
    assert.equal(m, null, `${path.relative(ROOT, f)} に旧表記「${m?.[0]}」`);
  }
  // 新ページのタイトル・説明文・OGP は BUYMO 表記
  for (const [f, html] of Object.entries(files)) {
    if (!f.endsWith('.html')) continue;
    assert.match(html, /<title>[^<]*BUYMO|<meta property="og:site_name" content="BUYMO 車買取"/, f);
    assert.match(html, /<link rel="icon" href="\/icon\.png" \/>/, `${f}: favicon`);
  }
});
