import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lineUserIdFromEmail, lineEmailFor, safePath, liffUrl, linePushText } from '../lib/line';

const U = 'U' + '0123456789abcdef'.repeat(2);

test('LINE会員のメールから LINE のユーザーIDを取り出す', () => {
  assert.equal(lineUserIdFromEmail(lineEmailFor(U)), U);
  assert.equal(lineUserIdFromEmail(lineEmailFor(U).toLowerCase()), U); // 認証側では小文字で保存される
  assert.equal(lineUserIdFromEmail('someone@example.com'), null);
  assert.equal(lineUserIdFromEmail(null), null);
});

test('戻り先はサイト内のパスだけ', () => {
  assert.equal(safePath('/listings'), '/listings');
  assert.equal(safePath('https://evil.example'), '/line');
  assert.equal(safePath('//evil.example'), '/line');
  assert.equal(safePath(undefined), '/line');
});

test('LINE のお知らせはミニアプリで開くリンクつき', () => {
  const t = linePushText({ title: '新着メッセージ', body: 'こんにちは', url: '/messages/abc' });
  assert.ok(t.startsWith('【BUYMO】新着メッセージ'));
  assert.ok(t.includes(liffUrl('/messages/abc')));
  assert.ok(liffUrl('/messages/abc').includes('to=%2Fmessages%2Fabc'));
});
