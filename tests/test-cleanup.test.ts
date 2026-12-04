import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testReason, confirmOk } from '../lib/test-cleanup';

test('デモ・テストのアカウントを見分ける', () => {
  assert.equal(testReason('demo.buyer@buymo-demo.jp'), 'デモ用アカウント');
  assert.ok(testReason('buymocars+buyer@gmail.com'));
  assert.ok(testReason('test01@example.com'));
  assert.ok(testReason('shop@example.com', '山田（テスト）'));
});

test('本物らしいアカウントは候補にしない', () => {
  assert.equal(testReason('yamada.taro@gmail.com', '山田 太郎'), null);
  assert.equal(testReason('contest@example.com'), null);
  assert.equal(testReason('latest.news@example.com'), null);
});

test('確認の文字', () => {
  assert.ok(confirmOk(' 削除する '));
  assert.ok(!confirmOk('削除'));
});
