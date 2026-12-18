// 査定写真アップロードの同一オリジン判定と HEIC の扱い。
// 2026-12-18、buymo.me からの写真送信が全て 403 になっていた不具合の再発防止。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSameOriginRequest, imageContentType } from '../lib/appraisal-upload';

function req(origin?: string, host = 'buymo.me'): Request {
  const headers: Record<string, string> = { 'x-forwarded-host': host };
  if (origin) headers.origin = origin;
  return new Request(`https://${host}/api/appraisal/upload`, { method: 'POST', headers });
}

test('buymo.me からの送信を通す（本番の環境変数が vercel ドメインでも）', () => {
  assert.equal(isSameOriginRequest(req('https://buymo.me')), true);
  assert.equal(isSameOriginRequest(req('https://www.buymo.me')), true);
  assert.equal(isSameOriginRequest(req('https://kaitori.buymo.me')), true);
});

test('プレビュー等、リクエストを受けたホスト自身からの送信を通す', () => {
  const preview = 'buymo-direct-git-fix-ais-projects.vercel.app';
  assert.equal(isSameOriginRequest(req(`https://${preview}`, preview)), true);
});

test('外部サイトからの送信は止める', () => {
  assert.equal(isSameOriginRequest(req('https://example.com')), false);
  assert.equal(isSameOriginRequest(req('https://buymo.me.example.com')), false);
  assert.equal(isSameOriginRequest(req('not a url')), false);
});

test('Origin がない環境は許容する', () => {
  assert.equal(isSameOriginRequest(req()), true);
});

test('HEIC は file.type が空でも拡張子から画像として扱う', () => {
  assert.equal(imageContentType('', 'heic'), 'image/heic');
  assert.equal(imageContentType('', 'heif'), 'image/heif');
  assert.equal(imageContentType('image/heic', 'heic'), 'image/heic');
  assert.equal(imageContentType('image/jpeg', 'jpg'), 'image/jpeg');
  assert.equal(imageContentType('', 'exe'), null);
  assert.equal(imageContentType('application/pdf', 'pdf'), null);
});

