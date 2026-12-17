import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CORE_KEYS, ROLES, visibleCount } from '../lib/ops/roles';
import { jpDay, jpDateTime } from '../lib/ops/sample-date';
import { formatSchedule } from '../lib/ops/case-view';

test('12の立場がそろっている（無料登録店・SV・加盟店審査中を追加）', () => {
  assert.deepEqual(ROLES.map((r) => r.key), ['kaitori', 'c2c_seller', 'c2c_buyer', 'direct_seller', 'direct_buyer', 'registered', 'listing', 'franchise_review', 'franchise', 'sv', 'hq', 'media']);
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

test('お客様向けの文言に「AI」「本部」を使わない（AI電話の表示は ai-call 側で「自動音声（AI）」と明示）／掲載店の画面に単価を出さない', () => {
  for (const r of ROLES.filter((x) => x.group === 'customer')) {
    const text = JSON.stringify(r);
    assert.doesNotMatch(text, /AI|本部/, r.key);
  }
  // 事業者向けで「本部」を使うのは「本部担当者」「本部へ」の導線だけ
  for (const r of ROLES.filter((x) => x.group === 'business')) {
    const text = JSON.stringify(r).replace(/本部担当者|本部へ/g, '');
    assert.doesNotMatch(text, /本部/, r.key);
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

test('料金の状態：事業者・運営に出し、お客様には出さない。金額は出さない', () => {
  for (const r of ROLES) {
    if (r.group === 'customer') assert.equal(r.billing, undefined, r.key);
    else if (r.key !== 'media') assert.ok(r.billing, r.key); // メディア管理は課金を扱わない
    if (r.billing) assert.doesNotMatch(JSON.stringify(r.billing), /[0-9０-９,]+\s*円/, r.key);
  }
});

test('見本の日付：曜日は計算する（2026-12-19は土曜、2026-12-21は月曜）・年を表示', () => {
  assert.equal(jpDay('2026-12-19'), '2026年12月19日（土）');
  assert.equal(jpDay('2026-12-21'), '2026年12月21日（月）');
  assert.throws(() => jpDay('2026-02-30'));
  assert.equal(jpDateTime('2026-12-18T10:30:00+09:00'), '2026年12月18日（金）10:30');
  assert.equal(formatSchedule('2026-12-20T13:00:00+09:00'), '2026年12月20日（日）13:00');
  const all = JSON.stringify(ROLES);
  assert.match(all, /2026年12月19日（土）/);
  assert.doesNotMatch(all, /（木）/);
});

test('見本の日付：ソースに手書きの曜日（例「12/19（木）」）を置かない', () => {
  const dirs = ['lib/ops', 'app/mock/ops', 'components/ops'];
  const re = /\d{1,2}[\/月]\d{1,2}日?\s*[（(][月火水木金土日][）)]/;
  for (const d of dirs) {
    const walk = (p: string): string[] => fs.statSync(p).isDirectory() ? fs.readdirSync(p).flatMap((f) => walk(path.join(p, f))) : [p];
    for (const f of walk(path.join(process.cwd(), d)).filter((x) => /\.(ts|tsx)$/.test(x) && !x.endsWith('sample-date.ts'))) {
      assert.doesNotMatch(fs.readFileSync(f, 'utf8'), re, f);
    }
  }
});
