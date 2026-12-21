import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAR_CATALOG, CAR_MAKER_NAMES, DOMESTIC_MAKERS, IMPORT_MAKERS, OTHER_MAKER, POPULAR_MAKERS, carModelsOf, modelChoices,
} from '../lib/car-catalog';
import { VEHICLE_CATALOG, CATALOG_MAKERS } from '../lib/vehicle-catalog';

// チャット査定・査定ページ・トップの査定フォームなどで選べるメーカーは、どれも車名の一覧を持つ（自由入力だけのメーカーを作らない）
const MUST_HAVE_LIST = [
  'トヨタ', 'ホンダ', '日産', 'スズキ', 'ダイハツ', 'マツダ', 'スバル', '三菱',
  'レクサス', 'BMW', 'メルセデス・ベンツ', 'アウディ', 'フォルクスワーゲン', 'ボルボ', 'MINI', 'プジョー', 'ルノー', 'フィアット',
  'アバルト', 'ジープ', 'ポルシェ', 'テスラ', 'シトロエン', 'アルファロメオ', 'ジャガー', 'ランドローバー',
];

test('主要メーカー（国産・輸入）すべてに車名の一覧がある', () => {
  for (const m of MUST_HAVE_LIST) assert.ok(carModelsOf(m).length >= 1, `${m} に車名がない`);
  for (const m of CAR_CATALOG) assert.ok(m.m.length >= 1, `${m.n} に車名がない`);
});

test('トヨタの一覧はプリウス・アクア・アルファードが先頭近くにある（人気の順）', () => {
  const t = carModelsOf('トヨタ');
  assert.deepEqual(t.slice(0, 3), ['プリウス', 'アクア', 'アルファード']);
});

test('チャットのボタンのメーカーはカタログにある', () => {
  for (const m of POPULAR_MAKERS) assert.ok(CAR_MAKER_NAMES.includes(m), m);
  assert.equal(DOMESTIC_MAKERS.length + IMPORT_MAKERS.length, CAR_CATALOG.length);
});

test('メーカー名・車名に重複がない', () => {
  assert.equal(new Set(CAR_MAKER_NAMES).size, CAR_MAKER_NAMES.length);
  for (const m of CAR_CATALOG) assert.equal(new Set(m.m.map((r) => r[0])).size, m.m.length, `${m.n} の車名が重複`);
});

test('旧インターフェース（vehicle-catalog）はカタログから作られ、独自のリストを持たない', () => {
  assert.deepEqual(CATALOG_MAKERS, [...CAR_MAKER_NAMES, OTHER_MAKER]);
  for (const m of CAR_CATALOG) assert.deepEqual(VEHICLE_CATALOG[m.n], [...m.m.map((r) => r[0]), 'その他']);
});

test('modelChoices：カタログの順を保ち、追加の候補は表記ゆれをまとめて後ろに足す', () => {
  const out = modelChoices('ホンダ', ['シビックタイプR', 'N-BOXカスタム', 'その他', '', 'N-BOXカスタム']);
  assert.equal(out[0], 'N-BOX');
  assert.ok(out.includes('シビック タイプR'));
  assert.ok(!out.includes('シビックタイプR'), '空白違いは同じ車名');
  assert.equal(out.filter((m) => m === 'N-BOXカスタム').length, 1);
  assert.ok(!out.includes('その他'));
  assert.deepEqual(modelChoices(OTHER_MAKER), []);
  assert.deepEqual(modelChoices('存在しないメーカー', ['A']), ['A']);
});

test('modelChoices：記号の違う別の車名はまとめない（フリードとフリード+）', () => {
  for (const m of CAR_CATALOG) assert.equal(modelChoices(m.n).length, m.m.length, `${m.n} の車名が欠けた`);
  assert.ok(modelChoices('ホンダ').includes('フリード+'));
});
