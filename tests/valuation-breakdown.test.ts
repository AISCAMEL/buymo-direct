import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateByFormula } from '../lib/valuation';
import { valuationBreakdown } from '../lib/valuation-breakdown';

test('価格要因と丸め調整の合計は参考価格と一致し、査定価格計算には触れない', () => {
  const input = { maker: 'トヨタ', model: 'プリウス', year: 2018, mileageKm: 62000, condition: 'good' };
  const before = estimateByFormula(input);
  const rows = valuationBreakdown(before.retailEst, before.retailBase, before.factors);
  assert.equal(rows.reduce((sum, row) => sum + row.impact, 0), before.retailEst);
  assert.equal(estimateByFormula(input).retailEst, before.retailEst);
  assert.ok(rows.some((row) => row.label === '丸め調整'));
});
