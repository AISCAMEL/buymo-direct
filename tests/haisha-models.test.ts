import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HAISHA_MAKERS, haishaModelGroups } from '../lib/haisha-models';
import { carModelsOf } from '../lib/car-catalog';

test('廃車ページ：メーカーの値は既存のまま（申込データと互換）', () => {
  assert.deepEqual([...HAISHA_MAKERS], ['トヨタ', '日産', 'ホンダ', 'スズキ', 'ダイハツ', 'マツダ', 'スバル', '三菱', '輸入車', 'その他']);
});

test('廃車ページ：国産メーカーは車種カタログの車名が候補に出る', () => {
  for (const m of HAISHA_MAKERS.filter((x) => x !== '輸入車' && x !== 'その他')) {
    const g = haishaModelGroups(m);
    assert.equal(g.length, 1, m);
    assert.ok(g[0].options.length > 0, m);
    assert.deepEqual(g[0].options.slice(0, 3), carModelsOf(m).slice(0, 3), m);
  }
  assert.ok(haishaModelGroups('トヨタ')[0].options.includes('アクア'));
});

test('廃車ページ：輸入車は輸入メーカーごとに「メーカー名 車名」で候補が出る', () => {
  const g = haishaModelGroups('輸入車');
  assert.ok(g.length >= 10);
  const benz = g.find((x) => x.label === 'メルセデス・ベンツ');
  assert.ok(benz && benz.options.every((o) => o.startsWith('メルセデス・ベンツ ')));
  for (const o of g.flatMap((x) => x.options)) assert.ok(o.length <= 60, o); // 申込APIの車名は60文字まで
});

test('廃車ページ：その他・空は候補なし（自由入力）', () => {
  assert.deepEqual(haishaModelGroups('その他'), []);
  assert.deepEqual(haishaModelGroups(''), []);
  assert.deepEqual(haishaModelGroups('カタログにないメーカー'), []);
});
