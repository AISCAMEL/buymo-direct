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

test('エスクローは手数料を差し引いた受け取り目安', () => {
  const l = priceLadder({ est: 1_660_000, lower: 1_530_000, upper: 1_790_000, retailEst: 2_000_000 });
  assert.equal(l.escrowFee, 39800);
  assert.equal(l.escrowNet, 1_900_000 - 39800);
  assert.equal(l.escrowGain, l.escrowNet - l.ai);
});

test('安い車でも順番がくずれない', () => {
  const l = priceLadder({ est: 80_000, lower: 50_000, upper: 100_000, retailEst: 90_000 });
  assert.ok(l.direct > l.ai);
  assert.ok(l.guarantee < l.ai);
});
