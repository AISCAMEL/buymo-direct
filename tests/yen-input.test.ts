import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { checkYen, formatYenInput, yenOf, YEN_MAX } from '../lib/yen';
import { hqQuote, parseQuote } from '../lib/hq-pricing';
import { YenInput } from '../components/YenInput';

(globalThis as { React?: unknown }).React = React; // JSX の変換（tsx）が参照する

// 2026-12-22：市場相場に 1397590 を入れると「有効な値を入力してください」で弾かれた（step=1000 が原因）
const quote = (over: Record<string, string> = {}) => {
  const f: Record<string, string> = { hq_market: '1397590', hq_direct: '1330000', price_low: '1070000', price_high: '1250000', hq_guarantee: '1040000', ...over };
  return parseQuote((k) => f[k]);
};

test('査定の提示：1円単位の市場相場（1397590）と従来の値（1330000 など）が、そのままの数値で通る', () => {
  assert.deepEqual(quote(), { ok: true, value: { market: 1397590, direct: 1330000, low: 1070000, high: 1250000, guarantee: 1040000 } });
  assert.deepEqual(quote({ hq_direct: '1330001', price_low: '1070003', price_high: '1249999', hq_guarantee: '1040007' }),
    { ok: true, value: { market: 1397590, direct: 1330001, low: 1070003, high: 1249999, guarantee: 1040007 } });
});

test('査定の提示：お客さまに見せる金額も丸めない', () => {
  const p = quote(); assert.ok(p.ok);
  const v = p.value;
  const q = hqQuote({ ai_price_low: null, ai_price_high: null, hq_market: v.market, hq_direct: v.direct, price_low: v.low, price_high: v.high, hq_guarantee: v.guarantee });
  assert.equal(q?.market, 1397590);
  assert.equal(q?.direct, 1330000);
});

test('査定の提示：市場相場が空欄ならダイレクト推奨価格、買取保証が空欄・0なら保証なし（従来どおり）', () => {
  const p = quote({ hq_market: '', hq_guarantee: '0' }); assert.ok(p.ok);
  assert.equal(p.value.market, 1330000);
  assert.equal(p.value.guarantee, null);
});

test('査定の提示：保存できないときは、どの欄がなぜだめかを返す', () => {
  const err = (o: Record<string, string>) => { const r = quote(o); assert.ok(!r.ok); return r.error; };
  assert.match(err({ hq_market: '-1' }), /市場相場（参考）：0以上の金額を入力してください/);
  assert.match(err({ hq_market: '9999999999' }), /市場相場（参考）：上限は999,999,999円です/);
  assert.match(err({ hq_direct: '' }), /ダイレクト推奨価格：金額を入力してください/);
  assert.match(err({ price_low: '1300000' }), /下限（.*1,300,000.*）が上限（.*1,250,000.*）より高く/);
});

test('カンマ・円記号・全角・空白が混ざっていても数値になる', () => {
  for (const s of ['1397590', '1,397,590', '１，３９７，５９０', '￥1,397,590', '¥1397590', '1,397,590円', ' 1 397 590 ', '1397590.0', 1397590]) assert.equal(yenOf(s), 1397590, String(s));
  assert.equal(yenOf('1330000'), 1330000);
  assert.equal(yenOf('0'), 0);
  assert.equal(yenOf(''), null);
  assert.equal(yenOf(null), null);
});

test('使えない金額は別の金額に化けず、理由が出る', () => {
  const msg = (s: string, rule = {}) => { const r = checkYen(s, rule); assert.ok(!r.ok, s); return r.message; };
  assert.match(msg('139万'), /数字だけで入力してください/);
  assert.match(msg('1.5'), /1円単位で入力してください/);
  assert.match(msg('-100'), /0以上の金額を入力してください/);
  assert.match(msg('0', { min: 1 }), /1円以上の金額を入力してください/);
  assert.match(msg('300', { max: 200 }), /上限は200円です/);
  assert.ok(checkYen(String(YEN_MAX)).ok);
  assert.equal(yenOf('1330000.5'), null);
});

test('表示はカンマ区切り。読めないものは打ったまま残す', () => {
  assert.equal(formatYenInput('1397590'), '1,397,590');
  assert.equal(formatYenInput('１３９７５９０'), '1,397,590');
  assert.equal(formatYenInput('100万'), '100万');
  assert.equal(formatYenInput(''), '');
});

test('YenInput：画面はカンマ区切り、送信する値は数字だけ。刻み幅の制限を持たない', () => {
  const html = renderToStaticMarkup(createElement(YenInput, { name: 'hq_market', defaultValue: 1397590 }));
  assert.match(html, /value="1,397,590"/);
  assert.match(html, /<input type="hidden" name="hq_market" value="1397590"\/>/);
  assert.doesNotMatch(html, /step=|type="number"|pattern=/);
});

// 金額欄が type="number"（刻み幅つき）に戻らないように見張る。対象外：％・年・km・件数、お試し表示の /demo
test('金額の入力欄は YenInput を使う（100以上の刻み幅を付けない）', () => {
  const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : e.name.endsWith('.tsx') ? [join(d, e.name)] : []));
  const bad: string[] = [];
  for (const f of [...files('app'), ...files('components')].filter((x) => !x.startsWith(join('app', 'demo')))) {
    const src = readFileSync(f, 'utf8');
    for (const [tag] of src.matchAll(/<input\b(?:=>|[^>])*>/g)) {
      const step = Number(/step=["{]*(\d+)/.exec(tag)?.[1] ?? 0);
      const km = /mileage/i.test(tag);
      const money = /name="[a-z_]*(price|amount|fee|cost|market|direct|guarantee|budget|income)[a-z_]*"/.test(tag) && /type="number"/.test(tag);
      if ((step >= 100 && !km) || money) bad.push(`${f}: ${tag.replace(/\s+/g, ' ').slice(0, 120)}`);
    }
  }
  assert.deepEqual(bad, []);
});
