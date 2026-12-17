import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CORE_KEYS, ROLES, visibleCount } from '../lib/ops/roles';

test('9つの立場がそろっている', () => {
  assert.deepEqual(ROLES.map((r) => r.key), ['kaitori', 'c2c_seller', 'c2c_buyer', 'direct_seller', 'direct_buyer', 'franchise', 'listing', 'hq', 'media']);
});

test('基本の9項目は、表示するか・出さない理由があるかのどちらか', () => {
  for (const r of ROLES) {
    for (const k of CORE_KEYS) {
      const shown = Boolean(r.sections[k]);
      const hidden = Boolean(r.hidden[k]);
      assert.ok(shown !== hidden, `${r.key}:${k}`);
    }
  }
});

test('入口を凝縮：次にやることは3件まで、大項目は12個まで', () => {
  for (const r of ROLES) {
    assert.ok(r.next.length >= 1 && r.next.length <= 3, r.key);
    assert.ok(visibleCount(r) <= 12, r.key);
  }
});

test('お客様向けの文言に「AI」「本部」を使わない／掲載店の画面に単価を出さない', () => {
  for (const r of ROLES.filter((x) => x.group !== 'operator')) {
    const text = JSON.stringify(r);
    assert.doesNotMatch(text, /AI|本部/, r.key);
  }
  const listing = JSON.stringify(ROLES.find((r) => r.key === 'listing'));
  assert.doesNotMatch(listing, /[0-9０-９,]+\s*円/);
  assert.match(listing, /成果課金/);
});

test('メディア管理：根拠のない順位表現を使わず、PR表示を分ける', () => {
  const media = JSON.stringify(ROLES.find((r) => r.key === 'media'));
  assert.match(media, /PR/);
  assert.doesNotMatch(media.replace(/根拠のない「No\.1」「最高値」/, ''), /No\.1|最高値|満足度/);
});
