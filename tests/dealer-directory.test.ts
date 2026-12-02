import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupByRegion, regionOf, REGIONS } from '../lib/dealer-directory';

test('47都道府県がすべて地方に入っている', () => {
  assert.equal(REGIONS.flatMap((r) => r.prefs).length, 47);
});

test('地方ごとに北から順に並ぶ', () => {
  const g = groupByRegion([
    { id: 'a', prefecture: '福岡県' },
    { id: 'b', prefecture: '福島県' },
    { id: 'c', prefecture: null },
    { id: 'd', prefecture: '東京都' },
  ]);
  assert.deepEqual(g.map((x) => x.region), ['北海道・東北', '関東', '九州・沖縄', 'その他']);
  assert.equal(regionOf('大阪府'), '近畿');
});
