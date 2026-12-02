import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeReferralCode, normalizeCode, canClaim } from '../lib/referral';

test('紹介コードは8文字で紛らわしい文字を含まない', () => {
  for (let i = 0; i < 50; i++) {
    const c = makeReferralCode();
    assert.match(c, /^[A-HJKMNP-Z2-9]{8}$/);
  }
});

test('入力コードの正規化', () => {
  assert.equal(normalizeCode(' ab cd-ef23 '), 'ABCDEF23');
  assert.equal(normalizeCode('xx'), null);
  assert.equal(normalizeCode('<script>'), null);
});

test('紹介として記録できる条件', () => {
  const now = new Date('2026-12-02T00:00:00Z');
  assert.ok(canClaim({ referrerId: 'a', userId: 'b', userCreatedAt: '2026-11-25T00:00:00Z', alreadyReferred: false, now }));
  assert.ok(!canClaim({ referrerId: 'a', userId: 'a', userCreatedAt: '2026-11-25T00:00:00Z', alreadyReferred: false, now }));
  assert.ok(!canClaim({ referrerId: 'a', userId: 'b', userCreatedAt: '2026-10-01T00:00:00Z', alreadyReferred: false, now }));
  assert.ok(!canClaim({ referrerId: 'a', userId: 'b', userCreatedAt: '2026-11-25T00:00:00Z', alreadyReferred: true, now }));
});
