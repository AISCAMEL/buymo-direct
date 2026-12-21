// 商品詳細の「売り手の受取額（参考）」：buyerSimulation の値から表示を組み立てる（請求ロジックは変えない）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buyerSimulation } from '../lib/fees';
import { sellerReceipt, minusYen } from '../lib/seller-receipt';
import { PRICING_DEFAULTS } from '../lib/pricing-config';

const IN_CAMPAIGN = new Date('2026-12-21T12:00:00+09:00');
const AFTER_CAMPAIGN = new Date('2027-04-01T00:00:00+09:00');

function receipt(price: number, opts: { useEscrow?: boolean; isDealerListing?: boolean; now?: Date } = {}) {
  const useEscrow = opts.useEscrow ?? true;
  const isDealerListing = opts.isDealerListing ?? false;
  const sim = buyerSimulation({ price, useEscrow, isKei: false, titleService: 'remote', garageProof: false, isDealerListing, now: opts.now ?? IN_CAMPAIGN }, PRICING_DEFAULTS);
  return { sim, r: sellerReceipt({ price, useEscrow, isDealerListing, sellerEscrow: sim.sellerEscrow, regularSellerEscrow: sim.regularSellerEscrow, sellerNet: sim.sellerNet, campaignActive: sim.campaignActive }) };
}

test('アクア ¥1,380,000・キャンペーン中：手数料 19,900（通常 39,800）→ 受取額 1,360,100／通常料金なら 1,340,200', () => {
  const { r } = receipt(1_380_000);
  assert.equal(r.kind, 'campaign');
  assert.equal(r.price, 1_380_000);
  assert.equal(r.fee, 19_900);
  assert.equal(r.regularFee, 39_800);
  assert.equal(r.net, 1_360_100);
  assert.equal(r.regularNet, 1_340_200);
  assert.equal(r.netEqualsPrice, false);
});

test('キャンペーン終了後は通常料金のみ（終了後の受取額の行は出さない）', () => {
  const { r } = receipt(1_380_000, { now: AFTER_CAMPAIGN });
  assert.equal(r.kind, 'regular');
  assert.equal(r.fee, 39_800);
  assert.equal(r.net, 1_340_200);
  assert.equal(r.regularNet, null);
});

test('エスクローを使わない取引：手数料 0 円・受取額＝車両価格', () => {
  const { r } = receipt(1_380_000, { useEscrow: false });
  assert.equal(r.kind, 'no-escrow');
  assert.equal(r.fee, 0);
  assert.equal(r.net, 1_380_000);
  assert.equal(r.regularNet, null);
  assert.equal(r.netEqualsPrice, true);
});

test('加盟店の出品：売り手側のエスクロー手数料 0 円・受取額＝車両価格', () => {
  const { r } = receipt(1_380_000, { isDealerListing: true });
  assert.equal(r.kind, 'dealer');
  assert.equal(r.fee, 0);
  assert.equal(r.net, 1_380_000);
  assert.equal(r.regularNet, null);
  assert.equal(r.netEqualsPrice, true);
});

test('表示を足しても買い手側の金額は変わらない（買い手のエスクロー手数料・総額）', () => {
  const { sim } = receipt(1_380_000);
  assert.equal(sim.buyerEscrow, 19_900);
  assert.equal(sim.regularBuyerEscrow, 39_800);
  const off = receipt(1_380_000, { useEscrow: false }).sim;
  assert.equal(off.buyerEscrow, 0);
});

test('差し引き表示：0 円は「0円」、それ以外はマイナス記号つき', () => {
  assert.equal(minusYen(0), '0円');
  assert.match(minusYen(19_900), /^−[¥￥]19,900$/);
});
