import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bodyToHtml,
  isNewsletterToken,
  renderNewsletterHtml,
  unsubscribeUrl,
  validateNewsletter,
  weeklyDraftBody,
  weeklyDraftSubject,
} from '../lib/newsletter/core';

test('入力チェック：件名・本文が必須、件名の改行は不可', () => {
  assert.ok(validateNewsletter('', '本文'));
  assert.ok(validateNewsletter('件名', ''));
  assert.ok(validateNewsletter('件名\n改行', '本文'));
  assert.equal(validateNewsletter('件名', '本文'), null);
});

test('本文HTML：タグは文字として出し、URLだけリンクにする', () => {
  const html = bodyToHtml('<script>alert(1)</script>\n詳しくはこちら https://buymo.me/listings');
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('<a href="https://buymo.me/listings"'));
});

test('メール全体：配信停止リンクと設定リンクが入る', () => {
  const stop = unsubscribeUrl('https://buymo.me/', 'abc');
  assert.equal(stop, 'https://buymo.me/newsletter/unsubscribe?token=abc');
  const html = renderNewsletterHtml({
    subject: '今週のお知らせ',
    body: 'こんにちは',
    siteUrl: 'https://buymo.me',
    unsubscribeUrl: stop,
  });
  assert.ok(html.includes('配信停止'));
  assert.ok(html.includes(stop));
  assert.ok(html.includes('/dashboard/settings'));
});

test('週刊テンプレート：新着・コラム・加盟店募集が入り、値下げ欄が残る', () => {
  const body = weeklyDraftBody({
    siteUrl: 'https://buymo.me',
    listings: [{ title: 'トヨタ プリウス', detail: '2021年式・180万円', url: 'https://buymo.me/listings/1' }],
    columns: [{ title: '車を高く売る方法', url: 'https://buymo.me/column/x' }],
  });
  assert.ok(body.includes('新着車両'));
  assert.ok(body.includes('トヨタ プリウス'));
  assert.ok(body.includes('値下げ'));
  assert.ok(body.includes('車を高く売る方法'));
  assert.ok(body.includes('加盟店募集'));
  assert.ok(body.includes('https://buymo.me/franchise'));
  assert.ok(body.includes('キャンペーン'));
});

test('週刊テンプレート：新着がなくても一覧への案内になる', () => {
  const body = weeklyDraftBody({ siteUrl: 'https://buymo.me', listings: [], columns: [] });
  assert.ok(body.includes('https://buymo.me/listings'));
  assert.ok(body.includes('https://buymo.me/column'));
});

test('件名とトークンの形', () => {
  assert.match(weeklyDraftSubject(new Date('2026-12-24T00:00:00Z')), /12月24日号/);
  assert.equal(isNewsletterToken('123e4567-e89b-12d3-a456-426614174000'), true);
  assert.equal(isNewsletterToken('abc'), false);
  assert.equal(isNewsletterToken(null), false);
});
