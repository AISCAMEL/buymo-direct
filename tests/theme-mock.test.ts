import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { THEME_VARIANTS, YELLOW_CANDIDATES, ON_YELLOW_TEXT, themeFrom, yellowFrom, variantSpec, contrast } from '../lib/theme-mock';

const page = fs.readFileSync(path.join(process.cwd(), 'app/mock/theme/page.tsx'), 'utf8');

test('配色モック：3案を URL で切り替え、初期表示は A 案・仮置きマスタード', () => {
  assert.equal(themeFrom(undefined).key, 'a');
  assert.equal(themeFrom('b').key, 'b');
  assert.equal(themeFrom(['c']).key, 'c');
  assert.equal(themeFrom('x').key, 'a');
  assert.equal(yellowFrom(undefined), 'mustard');
  assert.equal(yellowFrom('lp'), 'lp');
});

test('案が進むほどイエローの線は太く、主ボタンはどの案もティールのまま', () => {
  const [a, b, c] = (['a', 'b', 'c'] as const).map((k) => THEME_VARIANTS[k]);
  assert.ok(a.headerLine.px <= b.headerLine.px && b.headerLine.px <= c.headerLine.px);
  assert.ok(a.h2Line.px < b.h2Line.px && b.h2Line.px < c.h2Line.px);
  assert.ok(a.cardTop < b.cardTop && b.cardTop < c.cardTop);
  assert.ok(a.footerLine < b.footerLine && b.footerLine < c.footerLine);
  for (const v of [a, b, c]) assert.match(JSON.stringify(variantSpec(v)), /ティールグリーンのまま/);
});

test('イエローの上は濃い文字だけ。白文字は置かず、コントラストは 4.5:1 以上', () => {
  for (const y of Object.values(YELLOW_CANDIDATES)) {
    assert.ok(contrast(y.code, ON_YELLOW_TEXT) >= 4.5, y.code);
    assert.ok(contrast(y.soft, ON_YELLOW_TEXT) >= 4.5, y.soft);
    assert.ok(contrast(y.code, '#FFFFFF') < 4.5); // 白文字は読みにくい → 使わない
  }
  assert.doesNotMatch(page, /background: y\.code[^}]*color: '#fff/i);
  assert.doesNotMatch(page, /color: y\.code/); // イエローを文字色に使わない
});

test('色の比較モックは仮置きと明記（本番はB案 #D4A017 を採用済み）', () => {
  assert.match(page, /仮置き/);
  assert.match(page, /robots: \{ index: false, follow: false \}/);
  assert.match(page, /MockNotice/);
  const tw = fs.readFileSync(path.join(process.cwd(), 'tailwind.config.ts'), 'utf8');
  assert.match(tw, /mustard:\s*\{[^}]*500:\s*'#D4A017'/);
  for (const s of ['top', 'search', 'satei', 'for-shops', 'fc', 'dealers']) assert.ok(page.includes(`data-sample="${s}"`), s);
});
