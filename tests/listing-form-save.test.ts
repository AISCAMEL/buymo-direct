import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newUuid, TimeoutError, withTimeout } from '../lib/with-timeout';
import { trimLeadingZeros } from '../lib/number-input';
import { checkYen } from '../lib/yen';

test('先頭に残った0を取りのぞく（02014→2014）。0と小数はそのまま', () => {
  for (const [a, b] of [['02014', '2014'], ['085000', '85000'], ['000', '0'], ['0', '0'], ['0.5', '0.5'], ['00.5', '0.5'], ['-05', '-5'], ['', '']]) {
    assert.equal(trimLeadingZeros(a), b);
  }
});

test('年式・走行距離の理由は、金額ではなくその項目名で出す', () => {
  const year = { min: 1980, max: 2026, required: true, unit: '年', noun: '年式', grouping: false };
  assert.deepEqual(checkYen('2014', year), { ok: true, value: 2014 });
  assert.deepEqual(checkYen('２０１４', year), { ok: true, value: 2014 });
  const empty = checkYen('', year);
  assert.ok(!empty.ok && empty.message === '年式を入力してください');
  const old = checkYen('201', year);
  assert.ok(!old.ok && old.message === '1980年以上の年式を入力してください');
});

test('応答がない処理は、時間切れの理由で失敗し、中断の合図も届く', async () => {
  let aborted = false;
  await assert.rejects(
    withTimeout((s) => new Promise(() => s.addEventListener('abort', () => { aborted = true; })), 20, '応答なし'),
    (e: unknown) => e instanceof TimeoutError && e.message === '応答なし',
  );
  assert.equal(aborted, true);
  assert.equal(await withTimeout(async () => 'ok', 1000, 'x'), 'ok');
  await assert.rejects(withTimeout(async () => { throw new Error('元の理由'); }, 1000, 'x'), /元の理由/);
});

test('出品IDは正しい形の UUID', () => {
  assert.match(newUuid(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
