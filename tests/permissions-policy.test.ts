import { test } from 'node:test';
import assert from 'node:assert/strict';
import config from '../next.config';

// 出品の写真撮影のため camera は自サイトのみ許可。マイク等の制限は維持する。
test('Permissions-Policy：camera=(self)、マイクは禁止のまま、位置情報は自サイトのみ', async () => {
  const rules = await config.headers!();
  const value = rules.flatMap((r) => r.headers).find((h) => h.key === 'Permissions-Policy')?.value ?? '';
  const parts = Object.fromEntries(value.split(',').map((p) => p.trim().split('=') as [string, string]));
  assert.equal(parts.camera, '(self)');
  assert.equal(parts.microphone, '()');
  assert.equal(parts.geolocation, '(self)');
  assert.equal(parts['interest-cohort'], '()');
});
