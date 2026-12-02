import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkListing } from '../lib/listing-check';

const NOW = new Date('2026-12-02T00:00:00Z');
const base = {
  title: 'トヨタ プリウス S',
  maker: 'トヨタ',
  model: 'プリウス',
  year: 2019,
  mileage_km: 50000,
  price: 1500000,
  prefecture: '東京都',
  description: '禁煙車です。整備記録簿あり。タイヤは昨年交換しました。大切に乗ってきました。',
  imageCount: 10,
};

test('問題のない出品は何も見つからない', () => {
  assert.deepEqual(checkListing(base, { now: NOW, marketMedian: 1600000 }), []);
});

test('走行距離が年式に対して少なすぎると要確認', () => {
  const f = checkListing({ ...base, year: 2015, mileage_km: 3000 }, { now: NOW });
  assert.ok(f.some((x) => x.code === 'low_mileage' && x.level === 'ask'));
});

test('車検切れは要確認', () => {
  const f = checkListing({ ...base, shaken_until: '2026-01-31' }, { now: NOW });
  assert.ok(f.some((x) => x.code === 'shaken_expired'));
});

test('相場の4割未満は本部確認で、いちばん上に来る', () => {
  const f = checkListing({ ...base, price: 300000, shaken_until: '2025-01-01' }, { now: NOW, marketMedian: 1600000 });
  assert.equal(f[0].code, 'price_too_low');
  assert.equal(f[0].level, 'block');
});

test('電話番号の書き込みは表記の修正（伏せ字）', () => {
  const f = checkListing({ ...base, description: base.description + ' 連絡は090-1234-5678まで' }, { now: NOW });
  assert.ok(f.some((x) => x.code === 'contact_info' && x.level === 'fix'));
});

test('言い過ぎの表現を見つける', () => {
  const f = checkListing({ ...base, description: base.description + ' 絶対お得です' }, { now: NOW });
  assert.ok(f.some((x) => x.code === 'hype'));
});

import { medianFor } from '../lib/listing-check';

test('相場は同じ車種3台以上、なければメーカー5台以上、足りなければ判定しない', () => {
  const rows = [
    { maker: 'トヨタ', model: 'プリウス', price: 100 },
    { maker: 'トヨタ', model: 'プリウス', price: 200 },
    { maker: 'トヨタ', model: 'プリウス', price: 300 },
    { maker: 'トヨタ', model: 'アクア', price: 50 },
  ];
  assert.equal(medianFor(rows, 'トヨタ', 'プリウス'), 200);
  assert.equal(medianFor(rows, 'トヨタ', 'アクア'), null);
  assert.equal(medianFor(rows, 'ホンダ', 'フィット'), null);
});
