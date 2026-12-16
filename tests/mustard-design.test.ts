import { test } from 'node:test';
import assert from 'node:assert/strict';

test('B案（マスタード #D4A017）が共通デザインに入っている', async () => {
  const { readFileSync } = await import('node:fs');
  const tw = readFileSync('tailwind.config.ts', 'utf8');
  assert.match(tw, /mustard:\s*\{[^}]*500:\s*'#D4A017'/);
  const css = readFileSync('app/globals.css', 'utf8');
  for (const c of ['.h-accent', '.card-accent', '.badge-accent', '.btn-mustard', '.cta-strong']) assert.ok(css.includes(c), c);
  assert.match(readFileSync('components/Header.tsx', 'utf8'), /border-b-\[3px\] border-mustard-500/);
  assert.match(readFileSync('components/Footer.tsx', 'utf8'), /border-t-2 border-mustard-500/);
  // 主ボタンはティールのまま
  assert.match(readFileSync('components/Header.tsx', 'utf8'), /btn-primary whitespace-nowrap/);
});
