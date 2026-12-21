import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appraisalDisplay, appraisalBadge, validRange, type AppraisalRow } from '../lib/appraisal-display';
import { siteCase } from '../lib/case-status';

const base: AppraisalRow = { status: 'completed', ai_price_low: 500000, ai_price_high: 600000, price_low: null, price_high: null };

test('金額帯：0円・空・下限と上限の逆は無効', () => {
  assert.deepEqual(validRange(100, 200), { low: 100, high: 200 });
  assert.deepEqual(validRange(200, 200), { low: 200, high: 200 });
  assert.equal(validRange(0, 200), null);
  assert.equal(validRange(null, 200), null);
  assert.equal(validRange(300, 200), null);
  assert.equal(validRange(Number.NaN, 200), null);
});

test('査定完了でも金額が無い・矛盾 → 金額を出さず「金額を確認中」', () => {
  for (const r of [base, { ...base, price_low: 0, price_high: 0 }, { ...base, price_low: 700000, price_high: 600000 }]) {
    const d = appraisalDisplay(r);
    assert.equal(d.kind, 'checking');
    assert.equal(appraisalBadge(d).label, '金額を確認中');
  }
});

test('査定中・受付中は、保存済みの金額があっても金額・買取の申込を出さない', () => {
  const quoted = { ...base, price_low: 600000, price_high: 650000, hq_direct: 800000 };
  const d = appraisalDisplay({ ...quoted, status: 'in_review' });
  assert.equal(d.kind, 'waiting');
  assert.equal(appraisalBadge(d).label, '査定中');
  assert.equal(appraisalBadge(appraisalDisplay({ ...quoted, status: 'pending' })).label, '申請受付中');
  // はじめのAI査定は妥当な幅のときだけ参考に出す
  assert.deepEqual(d.kind === 'waiting' && d.ai, { low: 500000, high: 600000 });
  const bad = appraisalDisplay({ ...base, status: 'pending', ai_price_low: 600000, ai_price_high: 500000 });
  assert.equal(bad.kind === 'waiting' && bad.ai, null);
});

test('査定完了：本部の提示 → quote、幅だけ → range（状態は査定完了）', () => {
  const q = appraisalDisplay({ ...base, price_low: 600000, price_high: 650000, hq_direct: 800000 });
  assert.equal(q.kind, 'quote');
  assert.equal(appraisalBadge(q).label, '査定完了');
  const r = appraisalDisplay({ ...base, price_low: 600000, price_high: 650000 });
  assert.deepEqual(r, { kind: 'range', low: 600000, high: 650000 });
});

test('申込状況（/status）：査定完了でも金額が無ければ「査定中」のまま・金額は出さない', () => {
  const row = { id: 'abcdef12-0000', created_at: '2026-12-11T00:00:00Z', status: 'completed', maker: 'トヨタ', model: 'プリウス', year: 2018, contact_phone: '0900000000' };
  const none = siteCase({ ...row, price_low: null, price_high: null });
  assert.equal(none.stage, '査定中');
  assert.equal(none.range, null);
  const reversed = siteCase({ ...row, price_low: 700000, price_high: 600000 });
  assert.equal(reversed.stage, '査定中');
  assert.equal(reversed.range, null);
  assert.equal(siteCase({ ...row, price_low: 600000, price_high: 700000 }).stage, '査定額提示');
});
