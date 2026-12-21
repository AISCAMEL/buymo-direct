import { test } from 'node:test';
import assert from 'node:assert/strict';
import { priceLadder } from '../lib/price-ladder';

test('ダイレクトが一番上、AI査定が基準、買取保証が一番下', () => {
  const l = priceLadder({ est: 1_660_000, lower: 1_530_000, upper: 1_790_000, retailEst: 2_000_000 });
  assert.equal(l.direct, 1_900_000);
  assert.ok(l.direct > l.ai && l.ai > l.guarantee);
  assert.ok(l.market >= l.direct);
  assert.equal(l.directGain, 1_900_000 - 1_660_000);
});

test('エスクローで売ると売り手もエスクロー手数料（買い手と同額）を負担し、受け取り目安から差し引く', () => {
  const r = { est: 1_660_000, lower: 1_530_000, upper: 1_790_000, retailEst: 2_000_000 };
  const l = priceLadder(r, undefined, new Date('2027-04-01T00:00:00+09:00'));
  assert.equal(l.escrowFee, 39_800); // 190万円 → 200万円までの帯（通常料金）
  assert.equal(l.escrowNet, 1_900_000 - 39_800);
  assert.equal(l.escrowGain, l.escrowNet - l.ai);
  const c = priceLadder(r, undefined, new Date('2026-12-21T12:00:00+09:00'));
  assert.equal(c.escrowFee, 19_900); // リリースキャンペーン中は半額
  assert.equal(c.escrowNet, 1_900_000 - 19_900);
});

test('安い車でも順番がくずれない', () => {
  const l = priceLadder({ est: 80_000, lower: 50_000, upper: 100_000, retailEst: 90_000 });
  assert.ok(l.direct > l.ai);
  assert.ok(l.guarantee < l.ai);
});
