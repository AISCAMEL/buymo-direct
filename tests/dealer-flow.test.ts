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

test('掲載店/FCステップ文面に金額を出さない', () => {
  for (const wish of ['dealer_listing', 'dealer_franchise']) {
    const text = JSON.stringify(campaignPlanForWish(wish)!.steps);
    assert.doesNotMatch(text, /[0-9０-９][0-9０-９,]*\s*(円|%|％)/);
  }
});

// 動線分離（掲載店=/for-shops、FC=/fc）とステップメール発動の回帰テスト
