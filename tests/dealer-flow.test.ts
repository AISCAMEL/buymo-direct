import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CAMPAIGN_WISHES,
  campaignPlanForWish,
  dueStepIndex,
  isPlanComplete,
} from '../lib/lead-campaign';

const DAY = 86_400_000;
const created = new Date('2026-12-01T00:00:00Z').toISOString();

test('掲載店申込にステップメールが発動する（1・3・7・14日後、掲載店ページへ）', () => {
  const plan = campaignPlanForWish('dealer_listing')!;
  assert.equal(plan.track, 'listing');
  assert.equal(plan.stopWhenHandled, true);
  assert.equal(dueStepIndex(plan, created, 0, Date.parse(created) + 12 * 3600_000), null);
  assert.equal(dueStepIndex(plan, created, 0, Date.parse(created) + 1 * DAY), 0);
  assert.equal(dueStepIndex(plan, created, 1, Date.parse(created) + 3 * DAY), 1);
  assert.equal(dueStepIndex(plan, created, 3, Date.parse(created) + 14 * DAY), 3);
  assert.equal(dueStepIndex(plan, created, 4, Date.parse(created) + 365 * DAY), null);
  assert.equal(isPlanComplete(plan, 4), true);
  for (const s of plan.steps) assert.equal(s.ctaPath, '/for-shops');
});

test('定期処理を動かし始める前に送る日が来ていた回は飛ばし、これからの回だけ送る', () => {
  const plan = campaignPlanForWish('dealer_listing')!;
  const c = Date.parse(created);
  const since = c + 5 * DAY; // 1日後・3日後の分は動かす前
  assert.equal(dueStepIndex(plan, created, 0, since, since), null);
  assert.equal(dueStepIndex(plan, created, 0, c + 7 * DAY, since), 2);
  assert.equal(dueStepIndex(plan, created, 3, c + 14 * DAY, since), 3);
  assert.equal(dueStepIndex(plan, created, 0, c + 400 * DAY, c + 60 * DAY), null, '全部過ぎていれば何も送らない');
  const later = new Date(since + DAY).toISOString();
  assert.equal(dueStepIndex(plan, later, 0, since + 2 * DAY, since), 0, '動かしたあとの申込は今まで通り');
});

test('FC加盟店申込にステップメールが発動する（FCページ・説明会へ）', () => {
  const plan = campaignPlanForWish('dealer_franchise')!;
  assert.equal(plan.track, 'franchise');
  assert.equal(dueStepIndex(plan, created, 0, Date.parse(created) + 1 * DAY), 0);
  assert.ok(plan.steps.every((s) => s.ctaPath === '/fc' || s.ctaPath === '/seminar'));
});

test('プロ向け従来ステップは維持、対象外は null、取得対象に掲載店/FCを含む', () => {
  assert.equal(campaignPlanForWish('pro')!.track, 'pro');
  assert.equal(campaignPlanForWish('sole_proprietor'), null);
  assert.ok(ALL_CAMPAIGN_WISHES.includes('dealer_listing'));
  assert.ok(ALL_CAMPAIGN_WISHES.includes('dealer_franchise'));
});

test('掲載店のステップ文面に金額を出さない。FCは公開の費用（税込110万円・月額税別55,000円）だけ', () => {
  const AMOUNT = /[0-9０-９][0-9０-９,]*万?\s*(円|%|％)/g;
  assert.deepEqual(JSON.stringify(campaignPlanForWish('dealer_listing')!.steps).match(AMOUNT), null);
  const fc = JSON.stringify(campaignPlanForWish('dealer_franchise')!.steps);
  assert.deepEqual([...new Set(fc.match(AMOUNT))], ['110万円', '55,000円']);
  assert.match(fc, /110万円（税込）/);
  assert.match(fc, /55,000円（税別）/);
});

// 動線分離（掲載店=/for-shops、FC=/fc）とステップメール発動の回帰テスト
