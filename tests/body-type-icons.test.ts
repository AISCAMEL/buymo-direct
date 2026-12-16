import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BODY_TYPES } from '../lib/constants';
import { BODY_TYPE_ICONS } from '../lib/body-type-icons';

const ROOT = path.join(__dirname, '..');

test('ボディタイプ9種すべてに画像アイコンがあり、対応付けが正しい', () => {
  assert.deepEqual(BODY_TYPES, ['軽自動車', 'コンパクト', 'セダン', 'SUV', 'ミニバン', 'ワゴン', 'クーペ', 'オープン', 'その他']);
  const expected: Record<string, string> = {
    '軽自動車': 'kei', 'コンパクト': 'compact', 'セダン': 'sedan', 'SUV': 'suv', 'ミニバン': 'minivan',
    'ワゴン': 'wagon', 'クーペ': 'coupe', 'オープン': 'open', 'その他': 'other',
  };
  for (const b of BODY_TYPES) assert.equal(BODY_TYPE_ICONS[b], `/icons/body/${expected[b]}.png`, b);
  assert.equal(new Set(Object.values(BODY_TYPE_ICONS)).size, 9);
});

test('アイコン画像は 256×160 の透過PNG（RGBA）', () => {
  for (const src of Object.values(BODY_TYPE_ICONS)) {
    const buf = fs.readFileSync(path.join(ROOT, 'public', src));
    assert.equal(buf.toString('ascii', 1, 4), 'PNG', src);
    assert.equal(buf.readUInt32BE(16), 256, `${src} width`);
    assert.equal(buf.readUInt32BE(20), 160, `${src} height`);
    assert.equal(buf[25], 6, `${src} color type RGBA`);
  }
});

test('絞り込みのボタンは絵文字ではなく画像を使い、選択状態を aria-pressed で示す', () => {
  const src = fs.readFileSync(path.join(ROOT, 'components/SearchFilters.tsx'), 'utf8');
  assert.match(src, /<img src=\{icon\}/);
  assert.match(src, /aria-pressed=\{selected\}/);
  assert.doesNotMatch(src, /🚗|🚙|🚘|🛻|🚐|🚌|🏎|☀️/);
});
