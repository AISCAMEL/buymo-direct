import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookupNotice } from '../lib/status-lookup-notice';

test('照会の一言：見つかったとき・見つからないとき・エラー・通信失敗', () => {
  assert.deepEqual(lookupNotice({ ok: true, cases: [{}, {}] }), { kind: 'ok', text: '確認できました（2件）。下の「照会結果」に表示しています。' });
  assert.deepEqual(lookupNotice({ ok: true, cases: [] }), { kind: 'none', text: 'お申し込みは見つかりませんでした。' });
  assert.deepEqual(lookupNotice({ ok: false, error: '携帯電話番号の下4桁が一致しません。' }), { kind: 'error', text: '携帯電話番号の下4桁が一致しません。' });
  assert.equal(lookupNotice({ ok: false }).text, '確認できませんでした');
  assert.equal(lookupNotice(null).kind, 'error');
});
