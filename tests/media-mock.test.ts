import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CRITERIA, MEDIA, MEDIA_SHOPS, RELATION_LABEL, rankShops, totalScore, type MediaShop } from '../lib/media-mock';

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');
const PAGES = ['app/mock/media/page.tsx', 'app/mock/media/ranking/page.tsx', 'app/mock/media/area/[pref]/page.tsx', 'app/mock/media/shop/[id]/page.tsx', 'app/mock/media/criteria/page.tsx', 'app/mock/media/cta/page.tsx', 'components/MediaMock.tsx'];
const all = PAGES.map(read).join('\n') + read('lib/media-mock.ts');

test('配点は合計100点、必須は事業者情報', () => {
  assert.equal(CRITERIA.reduce((a, c) => a + c.points, 0), 100);
  assert.deepEqual(CRITERIA.filter((c) => c.required).map((c) => c.key), ['business']);
});

test('順位は点数で計算し、BUYMOを手で1位にしない（点数が低ければ下になる）', () => {
  const list = rankShops();
  for (let i = 1; i < list.length; i++) if (list[i].rank && list[i - 1].rank) assert.ok(list[i - 1].score >= list[i].score);
  const better: MediaShop = { ...MEDIA_SHOPS[3], id: 'x', name: 'テスト', facts: { ...MEDIA_SHOPS[0].facts, feeStated: 'yes', cancelStated: 'yes' } };
  const r = rankShops({}, [MEDIA_SHOPS[0], better]);
  assert.equal(r[0].shop.id, 'x');
  assert.ok(totalScore(better) > totalScore(MEDIA_SHOPS[0]));
  assert.doesNotMatch(read('lib/media-mock.ts'), /rank:\s*1\b/);
});

test('必須が未確認のお店は順位なし（確認中）、同点は同順位', () => {
  const b = rankShops().find((r) => r.shop.id === 'sample-other-b')!;
  assert.equal(b.rank, null);
  const a = { ...MEDIA_SHOPS[3], id: 'a', name: 'あ' }, c = { ...MEDIA_SHOPS[3], id: 'c', name: 'い' };
  const r = rankShops({}, [a, c]);
  assert.equal(r[0].rank, r[1].rank);
});

test('地域・ジャンルで自動的に絞り込まれる（加盟店・掲載店の追加先）', () => {
  assert.ok(rankShops({ pref: 'fukushima' }).some((r) => r.shop.relation === 'listing'));
  assert.ok(!rankShops({ pref: 'ibaraki' }).some((r) => r.shop.relation === 'listing'));
  assert.ok(rankShops({ genre: 'jiko' }).every((r) => r.shop.genres.includes('jiko')));
});

test('自社サービス・PRの表示、運営の明記、名前は1か所', () => {
  assert.equal(RELATION_LABEL.self?.label, '自社サービス');
  assert.match(RELATION_LABEL.franchise!.label, /PR/);
  assert.match(RELATION_LABEL.listing!.label, /PR/);
  assert.match(read('components/MediaMock.tsx'), /運営：\{MEDIA\.operator\}/);
  assert.ok(MEDIA.provisional);
  for (const p of PAGES) assert.doesNotMatch(read(p), /車買取比較ラボ/, p); // 名前は lib にだけ書く
});

test('No.1・最高値・口コミ・実績の数字を出さない。サンプルは明記', () => {
  const visible = all.replace(/「No\.1」「最高値」などの表示はしません/, '');
  assert.doesNotMatch(visible, /No\.?\s?1|ナンバーワン|最高値|業界最|満足度\d|★|\d+\s*件の(口コミ|実績)|買取実績\d/);
  assert.ok(MEDIA_SHOPS.filter((s) => s.relation !== 'self').every((s) => s.sample && /サンプル/.test(s.name)));
  for (const p of PAGES.filter((p) => p.startsWith('app/'))) assert.match(read(p), /index: false/, p);
});

test('申込は作らない：CTAは kaitori.buymo.me の査定・チャット・LINEへのリンクだけ', () => {
  assert.doesNotMatch(all, /<form|method="post"|fetch\(/i);
  const b = MEDIA_SHOPS.find((s) => s.id === 'buymo')!;
  assert.match(b.cta.satei!, /kaitori\.buymo\.me\/#satei/);
  assert.match(b.cta.chat!, /#chat/);
});

test('ジャンル別（軽自動車）と追加枠のデータ', async () => {
  const { MEDIA_GENRES, ADD_FIELDS, rankShops } = await import('../lib/media-mock');
  assert.ok(MEDIA_GENRES.kei);
  const kei = rankShops({ genre: 'kei' });
  assert.ok(kei.every((r) => r.shop.genres.includes('kei')));
  assert.ok(kei.some((r) => r.shop.id === 'buymo'));
  assert.ok(ADD_FIELDS.some((f) => f.key === 'relation' && f.required));
  const text = JSON.stringify(MEDIA_GENRES) + JSON.stringify(ADD_FIELDS);
  for (const ng of ['No.1', '最高値', '口コミ', '満足度', '絶対', '必ず高く']) assert.ok(!text.includes(ng), ng);
});
