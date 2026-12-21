import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jstInputToIso, isoToJstInput } from '../lib/jst-datetime';
import { normalizeSlots } from '../lib/appointments';
import { formMakers, formModels, searchMakers, searchModels } from '../lib/maker-options';
import { parseCSV, toImportRow, importKey } from '../lib/listing-import';
import { describeSearch, pickSearchParams, searchHref } from '../lib/search';

test('入力欄の日時は日本時間として扱い、往復しても変わらない', () => {
  assert.equal(jstInputToIso('2099-12-25T10:00'), '2099-12-25T01:00:00.000Z');
  assert.equal(jstInputToIso('2099-12-25T10:00:00.000Z'), '2099-12-25T10:00:00.000Z');
  assert.equal(isoToJstInput('2099-12-25T01:00:00+00:00'), '2099-12-25T10:00');
  assert.equal(isoToJstInput(jstInputToIso('2099-01-01T00:30')), '2099-01-01T00:30');
  assert.equal(jstInputToIso(''), null);
  assert.equal(jstInputToIso('abc'), null);
  assert.equal(isoToJstInput(null), '');
});

test('候補日時：日本時間・過去は除く・重複は1つ・早い順', () => {
  assert.deepEqual(normalizeSlots(['2099-12-26T10:00', '2099-12-25T10:00', '2099-12-25T10:00', '2001-01-01T10:00', '']),
    ['2099-12-25T01:00:00.000Z', '2099-12-26T01:00:00.000Z']);
});

test('メーカー・車種の選択肢は、一覧にない現在の値を必ず含める', () => {
  assert.ok(formMakers().includes('テスラ'));
  assert.ok(!formMakers().includes('輸入車'));
  assert.ok(formMakers('輸入車').includes('輸入車'));
  assert.ok(formModels('トヨタ', '珍しい車').includes('珍しい車'));
  assert.ok(formModels('輸入車', 'BMW').includes('BMW'));
  assert.deepEqual(formModels('', null), []);
  assert.ok(searchMakers().includes('輸入車'));
  assert.equal(searchModels('トヨタ').at(-1), 'その他');
});

test('CSV：引用符内のカンマ・改行・空行、必須の確認、同じ車の目印', () => {
  const rows = parseCSV('\uFEFFタイトル,メーカー,モデル,年式,走行距離(km),価格(円),都道府県,修復歴(0/1),説明\r\n"A, B",トヨタ,プリウス,2020,"30,000",1500000,東京都,1,"1行目\n2行目 ""良""" \r\n\r\nC,トヨタ,プリウス,2020,1,,東京都,0,\r\n');
  assert.equal(rows.length, 3);
  const a = toImportRow(rows[0], rows[1]);
  assert.ok('row' in a);
  assert.equal(a.row.title, 'A, B');
  assert.equal(a.row.mileage_km, 30000);
  assert.equal(a.row.repair_history, true);
  assert.equal(a.row.description, '1行目\n2行目 "良"');
  const b = toImportRow(rows[0], rows[2]);
  assert.ok('error' in b && b.error.includes('価格'));
  assert.equal(importKey(a.row), importKey({ ...a.row, title: 'Ａ, B' }));
  assert.notEqual(importKey(a.row), importKey({ ...a.row, mileage_km: 1 }));
});

test('保存する検索条件：画面の条件を落とさず、関係ないキーは入れない', () => {
  const p = { maker: 'トヨタ', prefs: '東京都,千葉県', price_min: '500000', price_max: '1500000', year_min: '2018', km_max: '50000', seller: 'dealer', color: 'ホワイト', drivetrain: '4WD', warranty: '1', shaken: '1' };
  const picked = pickSearchParams({ ...p, page: '3', view: 'list', q: '' });
  assert.deepEqual(picked, p);
  assert.deepEqual(Object.fromEntries(new URL(searchHref(picked), 'http://x').searchParams), p);
  assert.equal(describeSearch(picked), 'トヨタ / 東京都・千葉県 / 2018年〜 / 〜5万km / 50万円〜150万円 / 4WD / ホワイト / 車検残あり / 保証つき / 加盟店の車');
});
