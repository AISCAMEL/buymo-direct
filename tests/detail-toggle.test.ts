import { test } from 'node:test';
import assert from 'node:assert/strict';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DetailToggle } from '../components/admin/DetailToggle';

(globalThis as { React?: unknown }).React = React; // JSX の変換（tsx）が参照する

test('査定カードの詳細：最初は閉じていて、開閉の状態と対象が支援技術にも伝わる', () => {
  const html = renderToStaticMarkup(createElement(DetailToggle, { name: 'トヨタ プリウス', children: createElement('input', { name: 'x' }) }));
  const button = /<button[^>]*>/.exec(html)?.[0] ?? '';
  assert.match(button, /aria-expanded="false"/);
  assert.match(button, /min-h-\[48px\]/);
  assert.match(html, /詳細を開く/);
  const id = /aria-controls="([^"]+)"/.exec(button)?.[1];
  const region = html.split('<div').find((t) => t.includes(`id="${id}"`)) ?? '';
  assert.match(region, /hidden=""/);
});

test('閉じていても中身は残っている（入力途中の内容を消さない）', () => {
  const html = renderToStaticMarkup(createElement(DetailToggle, { name: 'a', children: createElement('input', { name: 'hq_market' }) }));
  assert.match(html, /name="hq_market"/);
});
