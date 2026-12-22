// 本部プライシング：AI査定（初回）→ 詳しい情報でのAI再査定（下書き）→ 本部が見直して提示する4つの価格。
// 提示は「市場の販売相場（参考）／ダイレクト販売／買取（すぐ現金化）／買取保証」。エスクローの受け取りも計算して見せる。
import { checkYen } from '@/lib/yen';
import { priceLadder, type PriceLadder } from '@/lib/price-ladder';
import { sellerSideEscrowFee } from '@/lib/fees';
import { formatYen } from '@/lib/format';

export type AppraisalPricingRow = {
  ai_price_low: number | null;
  ai_price_high: number | null;
  ai_retail_low?: number | null;
  ai_retail_high?: number | null;
  hq_suggested?: { lower: number; upper: number; est: number; retailEst: number; source?: string; at?: string } | null;
  price_low: number | null;
  price_high: number | null;
  hq_market?: number | null;
  hq_direct?: number | null;
  hq_guarantee?: number | null;
  hq_comment?: string | null;
};

const ok = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const BUYBACK_RATIO = 0.83; // 販売相場がないときの推定（lib/valuation と同じ比率）

/** 初回のAI査定（申し込み時点）のはしご。情報が足りなければ null。 */
export function initialLadder(r: AppraisalPricingRow): PriceLadder | null {
  if (!ok(r.ai_price_low) || !ok(r.ai_price_high)) return null;
  const est = Math.round((r.ai_price_low + r.ai_price_high) / 2);
  const retailEst = ok(r.ai_retail_low) && ok(r.ai_retail_high)
    ? Math.round((r.ai_retail_low + r.ai_retail_high) / 2)
    : Math.round(est / BUYBACK_RATIO);
  return priceLadder({ est, lower: r.ai_price_low, upper: r.ai_price_high, retailEst });
}

/** 詳しい情報でのAI再査定（下書き）のはしご。 */
export function suggestedLadder(r: AppraisalPricingRow): PriceLadder | null {
  const s = r.hq_suggested;
  if (!s || !ok(s.est)) return null;
  return priceLadder({ est: s.est, lower: s.lower, upper: s.upper, retailEst: s.retailEst });
}

export type HqQuote = {
  market: number;
  direct: number;
  buyLower: number;
  buyUpper: number;
  guarantee: number;
  escrowFee: number;
  escrowNet: number;
  comment: string | null;
};

/** 本部が提示した価格（提示済みのときだけ）。 */
export function hqQuote(r: AppraisalPricingRow, now: Date = new Date()): HqQuote | null {
  if (!ok(r.price_low) || !ok(r.price_high) || !ok(r.hq_direct)) return null;
  const direct = r.hq_direct;
  const fee = sellerSideEscrowFee(direct, undefined, false, true, now); // 売り手（個人）のエスクロー手数料：買い手と同額の価格帯定額
  return {
    market: ok(r.hq_market) ? r.hq_market : direct,
    direct,
    buyLower: r.price_low,
    buyUpper: r.price_high,
    guarantee: ok(r.hq_guarantee) ? r.hq_guarantee : 0,
    escrowFee: fee,
    escrowNet: Math.max(0, direct - fee),
    comment: r.hq_comment?.trim() || null,
  };
}

/** 本部の提示フォームの初期値：提示済み → AI再査定 → 初回AI の順。 */
export function quoteDefaults(r: AppraisalPricingRow): { market: number; direct: number; low: number; high: number; guarantee: number } | null {
  if (ok(r.hq_direct) && ok(r.price_low) && ok(r.price_high)) {
    return { market: r.hq_market ?? r.hq_direct, direct: r.hq_direct, low: r.price_low, high: r.price_high, guarantee: r.hq_guarantee ?? 0 };
  }
  const l = suggestedLadder(r) ?? initialLadder(r);
  if (!l) return null;
  return { market: l.market, direct: l.direct, low: l.aiLower, high: l.aiUpper, guarantee: l.guarantee };
}

/** 本部の提示フォームの金額の決まり（画面とサーバーで同じものを使う）。1円単位・0以上。 */
export const QUOTE_FIELDS: readonly { name: string; label: string; required?: boolean; min?: number }[] = [
  { name: 'hq_market', label: '市場相場（参考）' },
  { name: 'hq_direct', label: 'ダイレクト推奨価格', required: true, min: 1 },
  { name: 'price_low', label: 'すぐ買取（下限）', required: true, min: 1 },
  { name: 'price_high', label: 'すぐ買取（上限）', required: true, min: 1 },
  { name: 'hq_guarantee', label: '買取保証' },
];

export type QuoteInput = { market: number; direct: number; low: number; high: number; guarantee: number | null };

/** 本部の提示フォームの金額を読み取る。使えない金額は、どの欄がなぜだめかを返す。 */
export function parseQuote(get: (name: string) => unknown): { ok: true; value: QuoteInput } | { ok: false; error: string } {
  const v: Record<string, number | null> = {};
  for (const f of QUOTE_FIELDS) {
    const r = checkYen(get(f.name), f);
    if (!r.ok) return { ok: false, error: `${f.label}：${r.message}` };
    v[f.name] = r.value;
  }
  const direct = v.hq_direct!, low = v.price_low!, high = v.price_high!;
  if (low > high) return { ok: false, error: `すぐ買取の下限（${formatYen(low)}）が上限（${formatYen(high)}）より高くなっています。下限は上限以下にしてください` };
  // 市場相場が空欄・0円ならダイレクト推奨価格を使う。買取保証が空欄・0円なら保証なし
  return { ok: true, value: { market: v.hq_market || direct, direct, low, high, guarantee: v.hq_guarantee || null } };
}

/** LINE・お知らせ用の短い文面。 */
export function quoteSummary(car: string, q: HqQuote): string {
  const lines = [
    `${car}の査定結果です（担当者が詳しい情報をもとに見直しました）。`,
    `・ダイレクト販売の推奨価格：${formatYen(q.direct)}`,
    `　（エスクロー利用時の受け取り目安：${formatYen(q.escrowNet)}）`,
    `・すぐ買取：${formatYen(q.buyLower)}〜${formatYen(q.buyUpper)}`,
  ];
  if (q.guarantee > 0) lines.push(`・買取保証：${formatYen(q.guarantee)}`);
  if (q.comment) lines.push('', `担当者より：${q.comment}`);
  lines.push('', 'マイページで売り方を選んで、そのまま進められます。');
  return lines.join('\n');
}
