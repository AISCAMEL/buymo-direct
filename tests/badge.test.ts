import { test } from 'node:test';
import assert from 'node:assert/strict';
import { badgeText, countLabel, labelWithCount } from '../lib/badge';

test('件数バッジ：0件は出さない・100件以上は 99+', () => {
  assert.equal(badgeText(0), null);
  assert.equal(badgeText(-1), null);
  assert.equal(badgeText(undefined), null);
  assert.equal(badgeText(Number.NaN), null);
  assert.equal(badgeText(1), '1');
  assert.equal(badgeText(99), '99');
  assert.equal(badgeText(100), '99+');
});

test('読み上げのラベルは件数と一致する', () => {
  assert.equal(countLabel(3), '3件');
  assert.equal(countLabel(120), '99件以上');
  assert.equal(labelWithCount('マイページ', '未読メッセージ', 3), 'マイページ（未読メッセージ 3件）');
  assert.equal(labelWithCount('マイページ', '未読メッセージ', 0), 'マイページ');
});
