import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReplyCandidates } from '../lib/ai-reply';

test('JSON配列から3つ取り出す', () => {
  const r = parseReplyCandidates('```json\n["はい、大丈夫です。","土曜はいかがですか？","走行距離を教えてください。","4つ目"]\n```');
  assert.deepEqual(r, ['はい、大丈夫です。', '土曜はいかがですか？', '走行距離を教えてください。']);
});

test('箇条書きでも拾う', () => {
  const r = parseReplyCandidates('1. ありがとうございます。\n2. 確認します。\n- 日程を教えてください。');
  assert.deepEqual(r, ['ありがとうございます。', '確認します。', '日程を教えてください。']);
});

test('空なら空配列', () => {
  assert.deepEqual(parseReplyCandidates(''), []);
});
