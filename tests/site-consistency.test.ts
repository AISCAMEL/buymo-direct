// お客さま向けページの表記のそろえ：電話・LINE・住所・査定時間、FC3ページの役割、孤立ページへのリンク、確認用アドレスの noindex
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import nextConfig from '../next.config';
import { LINE_URL, PHONE_DISPLAY } from '../lib/contact';
import { OPERATOR } from '../lib/operator';

const ROOT = path.join(__dirname, '..');
const read = (f: string) => readFileSync(path.join(ROOT, f), 'utf8');
const walk = (d: string): string[] => readdirSync(path.join(ROOT, d)).flatMap((n) => {
  const f = path.join(d, n);
  return statSync(path.join(ROOT, f)).isDirectory() ? walk(f) : /\.(tsx?|html|js)$/.test(n) ? [f] : [];
});
const files = ['app', 'components', 'lib', 'public/lp', 'scripts'].flatMap(walk).filter((f) => !f.startsWith(path.join('app', 'admin')));

test('担当直通の番号を出さず、電話・LINE・本店の住所は1つにそろえる', () => {
  for (const f of files) {
    const s = read(f);
    assert.ok(!s.includes('080-6318-3532'), `${f}: 担当直通の番号`);
    for (const [n] of s.matchAll(/050-\d{4}-\d{4}/g)) assert.equal(n, PHONE_DISPLAY, f);
    for (const [u] of s.matchAll(/https:\/\/lin\.ee\/[A-Za-z0-9]+/g)) assert.equal(u, LINE_URL, f);
    for (const [a] of s.matchAll(/〒979-0204[^<'"`／\n]*/g)) assert.equal(a.trim(), OPERATOR.address, f);
  }
});

test('かんたん査定の所要時間は「約1分」にそろえる', () => {
  for (const f of files) {
    const s = read(f);
    assert.ok(!/約3分/.test(s), `${f}: 約3分`);
    if (/kaitori/.test(f)) assert.ok(!/(?<![約0-9])1分(?!に)/.test(s), `${f}: 「約」のない1分`);
  }
});

test('FC：検索の正規ページは /fc。/franchise と /lp/fc は /fc を指す', () => {
  assert.match(read('app/fc/page.tsx'), /canonical: '\/fc'/);
  assert.match(read('app/franchise/page.tsx'), /canonical: '\/fc'/);
  assert.ok(read('app/lp/fc/lp-html.ts').includes('<link rel="canonical" href="https://buymo.me/fc">'));
});

test('どこからもリンクのなかった5ページに、フッターからたどれる', () => {
  const footer = read('components/Footer.tsx');
  for (const p of ['/skills', '/market', '/transport', '/documents/pictures', '/learn']) assert.ok(footer.includes(`href: '${p}'`), p);
});

test('*.vercel.app は noindex、本番ドメインには付けない', async () => {
  const rule = (await nextConfig.headers!()).find((h) => h.headers.some((x) => x.key === 'X-Robots-Tag'))!;
  const host = new RegExp(`^${(rule.has![0] as { value: string }).value}$`);
  assert.ok(host.test('buymo-direct.vercel.app'));
  for (const h of ['buymo.me', 'www.buymo.me', 'kaitori.buymo.me', 'haisha.buymo.me']) assert.ok(!host.test(h), h);
});

test('来店は10:00〜18:00、加盟店の本部サポートは平日10:00〜18:00にそろえる', () => {
  assert.equal(OPERATOR.visitHours, '10:00〜18:00');
  assert.equal(OPERATOR.dealerSupportHours, '平日 10:00〜18:00');
  for (const f of files) assert.ok(!/10:00〜17:00/.test(read(f)), f);
  for (const a of ['iwaki/', '']) assert.ok(read(`public/lp/kaitori/area/${a}index.html`).includes(OPERATOR.visitHours), a);
});
