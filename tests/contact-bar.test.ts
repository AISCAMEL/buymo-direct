import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { contactBarMode } from '../lib/contact-bar';

const ROOT = path.resolve(__dirname, '..');

test('査定ページだけ電話・LINEを小さく出す。ほかのページは今までどおり', () => {
  assert.equal(contactBarMode('/listings/valuation'), 'compact');
  assert.equal(contactBarMode('/listings/valuation/result'), 'compact');
  for (const p of ['/', '/listings', '/listings/abc', '/listings/valuations', '/sell', '/dashboard', '/company']) assert.equal(contactBarMode(p), 'full', p);
  for (const p of ['/admin', '/admin/inquiries', '/dealer', '/messages/1', '/line']) assert.equal(contactBarMode(p), 'none', p);
});

test('小さい相談バーは電話・LINEの番号とリンク先を変えず、電話を塗りつぶしの大ボタンにしない', () => {
  const src = fs.readFileSync(path.join(ROOT, 'components/BottomNavLinks.tsx'), 'utf8');
  const compact = src.slice(src.indexOf("contactMode === 'compact'"), src.indexOf("contactMode === 'full'"));
  assert.ok(compact.includes('href={PHONE_TEL}') && compact.includes('href={LINE_URL}'), '電話・LINEは lib/contact の値を使う');
  assert.ok(compact.includes('電話で相談'));
  assert.ok(!/bg-navy-600/.test(compact), '電話が主導線の色になっている');
  assert.ok(/h-7/.test(compact) && !/h-10/.test(compact), '小さい高さ');
  assert.ok(!compact.includes('AI') && !compact.includes('本部'));
  const full = src.slice(src.indexOf("contactMode === 'full'"));
  assert.ok(full.includes('bg-navy-600') && full.includes('h-10'), 'ほかのページの大きい相談バーはそのまま');
});

test('画面下のチャットボタンは下部メニューの高さに合わせて、そのすぐ上に出る', () => {
  const src = fs.readFileSync(path.join(ROOT, 'components/ValuationChatHelp.tsx'), 'utf8');
  assert.match(src, /bottom-\[calc\(var\(--bottom-nav-h,[^)]*\)\+0\.75rem\)\]/);
  const nav = fs.readFileSync(path.join(ROOT, 'components/BottomNavLinks.tsx'), 'utf8');
  assert.ok(nav.includes("'--bottom-nav-h'") && nav.includes('ResizeObserver'));
});
