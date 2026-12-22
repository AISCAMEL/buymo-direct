import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dealerEmptyMessage, filterDealersByArea, groupByRegion, regionOf, REGIONS } from '../lib/dealer-directory';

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

test('全国は全掲載店を表示し、空表示文言は地域選択と切り分ける', () => {
  const rows = [{ prefecture: '福島県' }, { prefecture: '大阪府' }, { prefecture: null }];
  assert.deepEqual(filterDealersByArea(rows), rows);
  assert.deepEqual(filterDealersByArea(rows, undefined, '近畿'), [rows[1]]);
  assert.deepEqual(filterDealersByArea(rows, '福島県'), [rows[0]]);
  assert.equal(dealerEmptyMessage(), '現在、掲載店・加盟店はありません。');
  assert.equal(dealerEmptyMessage(undefined, '近畿'), '近畿の掲載店・加盟店は、まだありません。');
  assert.equal(dealerEmptyMessage('大阪府'), '大阪府の掲載店・加盟店は、まだありません。');
});
