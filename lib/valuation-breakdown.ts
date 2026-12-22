import type { ValuationFactor } from '@/lib/valuation';

export function valuationBreakdown(referencePrice: number, basePrice: number, factors: ValuationFactor[]): ValuationFactor[] {
  const rows: ValuationFactor[] = [
    { label: '新車相当価格', impact: basePrice, note: 'メーカー別の計算基準' },
    ...factors,
  ];
  const adjustment = Math.round(referencePrice) - rows.reduce((sum, row) => sum + row.impact, 0);
  if (adjustment !== 0) rows.push({ label: '丸め調整', impact: adjustment, note: '要因ごとの丸めを反映' });
  return rows;
}
