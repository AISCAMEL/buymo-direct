// 車両査定ロジック（サーバー側・高機能版）。
// 1) 実出品データ（同条件の現役出品）で相場を裏付け、2) 計算式で価格要因を分解、
// 3) ANTHROPIC_API_KEY があればAIでレンジ・コメント・売り方を精緻化。
import {
  getValuationAiSettings, shouldCorrect, lookupKaitoriMarket, blendMarket, buybackFromMarket, marketAiAvailable,
  DEFAULT_VALUATION_AI_SETTINGS, type ValuationAiSettings,
} from '@/lib/valuation-ai';
import { createServiceClient } from '@/lib/supabase/service';

export type ValuationInput = {
  maker: string;
  model?: string;
  year: number;
  mileageKm: number;
  condition: string;
  /** 車検: 'valid'=あり(有効) / 'none'=なし・切れ */
  shaken?: 'valid' | 'none';
  /** 事故歴: 'none'=なし / 'repaired'=修復歴あり */
  accident?: 'none' | 'repaired';
  /** 追加情報（精度向上・任意） */
  grade?: string;
  color?: string;
  options?: string[];
  region?: string;
};

export type ValuationFactor = { label: string; impact: number; note?: string };
export type HistogramBucket = { label: string; count: number };
export type TrendPoint = { label: string; value: number };

/** 装備オプションの加点（ダイレクト販売相場への寄与・円）。 */
export const OPTION_VALUES: Record<string, number> = {
  'カーナビ': 80_000,
  'サンルーフ': 120_000,
  '本革シート': 150_000,
  'ETC': 20_000,
  'ドライブレコーダー': 30_000,
  'アルミホイール': 50_000,
  'バックカメラ': 40_000,
  '4WD': 100_000,
  '両側パワースライド': 80_000,
  '衝突被害軽減ブレーキ': 60_000,
};
export const OPTION_KEYS = Object.keys(OPTION_VALUES);
const POPULAR_COLORS = ['ホワイト', 'ブラック'];

export type ValuationResult = {
  // 買取目安
  lower: number;
  upper: number;
  est: number;
  // ダイレクト販売目安（買取より高め）
  retailLower: number;
  retailUpper: number;
  retailEst: number;
  retailBase: number;
  source: 'ai' | 'formula';
  reasoning?: string;
  marketComment?: string;
  confidence: 'high' | 'medium' | 'low';
  sampleCount: number;
  recommend: 'direct' | 'buyback' | 'either';
  factors: ValuationFactor[];
  histogram: HistogramBucket[];
  trend: TrendPoint[];
};

const MAKER_BASE_PRICE: Record<string, number> = {
  レクサス: 5_500_000, 輸入車: 4_200_000, トヨタ: 2_800_000, ホンダ: 2_400_000,
  日産: 2_200_000, マツダ: 2_200_000, スバル: 2_300_000, 三菱: 2_000_000,
  スズキ: 1_300_000, ダイハツ: 1_200_000, その他: 2_000_000,
};

const roundMan = (n: number) => Math.round(n / 10000) * 10000;

/** 計算式による相場推定＋価格要因の内訳（ダイレクト販売相場ベース）。 */
export function estimateByFormula(input: ValuationInput): { retailEst: number; retailBase: number; factors: ValuationFactor[] } {
  const { maker, year, mileageKm, condition } = input;
  const base = MAKER_BASE_PRICE[maker] ?? 2_000_000;
  const age = Math.max(0, new Date().getFullYear() - year);

  // 年次減価
  let residual = 1.0;
  for (let i = 0; i < age; i++) {
    const rate = i < 3 ? 0.18 : i < 6 ? 0.12 : 0.08;
    residual *= 1 - rate;
  }
  const core = base * residual; // 年式反映後の素価

  // 走行距離係数（15000km/年を基準）
  const stdMileage = age * 15000;
  const excessKm = Math.max(0, mileageKm - stdMileage);
  const mileageFactor = Math.max(0.4, 1 - excessKm * 0.000008);

  const condFactor = ({ excellent: 1.15, good: 1.0, fair: 0.82 } as Record<string, number>)[condition] ?? 1.0;
  const shakenFactor = input.shaken === 'valid' ? 1.03 : input.shaken === 'none' ? 0.96 : 1.0;
  const accidentFactor = input.accident === 'repaired' ? 0.7 : 1.0;

  const colorFactor = input.color && POPULAR_COLORS.includes(input.color) ? 1.03 : 1.0;
  const opts = (input.options ?? []).filter((o) => OPTION_VALUES[o]);
  const optionsBonus = opts.reduce((s, o) => s + (OPTION_VALUES[o] ?? 0), 0);

  const s1 = core * mileageFactor;
  const s2 = s1 * condFactor;
  const s3 = s2 * shakenFactor;
  const s4 = s3 * accidentFactor;
  const s5 = s4 * colorFactor;
  const retailEst = Math.max(50_000, Math.round(s5 + optionsBonus));

  const factors: ValuationFactor[] = [
    { label: `年式（${age}年落ち）`, impact: roundMan(core - base), note: `新車相当 ${roundMan(base) / 10000}万円 から減価` },
    { label: '走行距離', impact: roundMan(s1 - core), note: `${Number(mileageKm).toLocaleString('ja-JP')}km（基準 ${stdMileage.toLocaleString('ja-JP')}km）` },
    { label: 'コンディション', impact: roundMan(s2 - s1), note: condition === 'excellent' ? '優良' : condition === 'fair' ? '普通' : '良好' },
    { label: '車検', impact: roundMan(s3 - s2), note: input.shaken === 'valid' ? 'あり（有効）' : input.shaken === 'none' ? 'なし・切れ' : '不明' },
    { label: '事故・修復歴', impact: roundMan(s4 - s3), note: input.accident === 'repaired' ? '修復歴あり' : 'なし' },
    { label: '人気カラー', impact: roundMan(s5 - s4), note: input.color ?? '—' },
    { label: '装備オプション', impact: roundMan(optionsBonus), note: opts.length ? opts.join('・') : 'なし' },
  ].filter((f) => f.impact !== 0 || f.label.startsWith('年式') || f.label === '走行距離');

  return { retailEst, retailBase: roundMan(base), factors };
}

/** 価格配列から相場分布ヒストグラム（5区間）を作る。 */
function buildHistogram(prices: number[]): HistogramBucket[] {
  if (prices.length < 4) return [];
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (max <= min) return [];
  const bins = 5;
  const width = (max - min) / bins;
  const buckets: HistogramBucket[] = Array.from({ length: bins }, (_, i) => {
    const lo = min + width * i;
    const hi = i === bins - 1 ? max : min + width * (i + 1);
    return { label: `${Math.round(lo / 10000)}〜${Math.round(hi / 10000)}万`, count: 0 };
  });
  for (const p of prices) {
    let idx = Math.floor((p - min) / width);
    if (idx >= bins) idx = bins - 1;
    if (idx < 0) idx = 0;
    buckets[idx].count++;
  }
  return buckets;
}

/** 同条件の現役出品から相場を集計（ダイレクト販売＝掲載価格ベース）＋分布。 */
async function gatherComparables(input: ValuationInput): Promise<{ count: number; median: number; low: number; high: number; histogram: HistogramBucket[] }> {
  try {
    const svc = createServiceClient();
    const pick = async (useModel: boolean, span: number) => {
      let q = svc.from('listings').select('price').eq('status', 'active').eq('maker', input.maker)
        .gte('year', input.year - span).lte('year', input.year + span);
      if (useModel && input.model) q = q.eq('model', input.model);
      const { data } = await q.limit(300);
      return (data ?? []).map((r: { price: number }) => r.price).filter((n) => Number.isFinite(n) && n > 0);
    };
    let prices = input.model ? await pick(true, 2) : [];
    if (prices.length < 3) prices = await pick(false, 3); // モデル一致が少なければメーカー＋年式幅で補完
    if (prices.length === 0) return { count: 0, median: 0, low: 0, high: 0, histogram: [] };
    const sorted = [...prices].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    return { count: prices.length, median, low: sorted[0], high: sorted[sorted.length - 1], histogram: buildHistogram(prices) };
  } catch {
    return { count: 0, median: 0, low: 0, high: 0, histogram: [] };
  }
}

/** 過去の査定履歴から相場トレンド（月次平均・直近6点）を作る。 */
async function getValuationTrend(input: ValuationInput): Promise<TrendPoint[]> {
  try {
    const svc = createServiceClient();
    const since = new Date(Date.now() - 300 * 86_400_000).toISOString();
    let q = svc.from('valuations').select('price_est, created_at').eq('maker', input.maker)
      .gte('created_at', since).order('created_at', { ascending: true }).limit(2000);
    if (input.model) q = q.eq('model', input.model);
    const { data } = await q;
    const rows = (data ?? []) as { price_est: number; created_at: string }[];
    if (rows.length < 6) return [];
    const byMonth = new Map<string, { sum: number; n: number }>();
    for (const r of rows) {
      if (!Number.isFinite(r.price_est) || r.price_est <= 0) continue;
      const d = new Date(r.created_at);
      const key = `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      const cur = byMonth.get(key) ?? { sum: 0, n: 0 };
      cur.sum += r.price_est; cur.n++; byMonth.set(key, cur);
    }
    const points = [...byMonth.entries()].map(([label, v]) => ({ label, value: Math.round(v.sum / v.n) }));
    return points.slice(-6);
  } catch {
    return [];
  }
}

function confidenceFromSample(n: number): 'high' | 'medium' | 'low' {
  return n >= 8 ? 'high' : n >= 3 ? 'medium' : 'low';
}

function recommendOf(input: ValuationInput): 'direct' | 'buyback' | 'either' {
  if (input.accident === 'repaired' || input.condition === 'fair') return 'buyback';
  if (input.condition === 'excellent' && input.shaken === 'valid') return 'direct';
  return 'either';
}

function buildResult(
  retailEst: number, retailBase: number, factors: ValuationFactor[],
  comps: { count: number; median: number; histogram: HistogramBucket[] }, trend: TrendPoint[],
  source: 'ai' | 'formula', input: ValuationInput, settings: ValuationAiSettings, reasoning?: string, marketComment?: string,
  recommend?: 'direct' | 'buyback' | 'either',
): ValuationResult {
  const retailLower = roundMan(retailEst * 0.9);
  const retailUpper = roundMan(retailEst * 1.1);
  // 表示額 ＝ 相場の推定 × 係数 − 諸費用（係数・諸費用は /admin/valuation-ai で変更）
  const b = buybackFromMarket(retailEst, settings);
  return {
    lower: b.lower,
    upper: b.upper,
    est: b.est,
    retailLower: Math.max(80_000, retailLower),
    retailUpper: Math.max(120_000, retailUpper),
    retailEst: Math.round(retailEst),
    retailBase,
    source,
    reasoning,
    marketComment,
    confidence: confidenceFromSample(comps.count),
    sampleCount: comps.count,
    recommend: recommend ?? recommendOf(input),
    factors,
    histogram: comps.histogram,
    trend,
  };
}

export type ValuateOptions = {
  /** 実際のメーカー名（価格表の区分が「その他」「輸入車」のときの検索用） */
  makerLabel?: string;
  /** 一覧にない車種（自由入力） */
  modelCustom?: boolean;
  /** お客様を待たせる上限（未指定なら設定値） */
  timeoutMs?: number;
  /** 保存済みの相場を使わずに調べ直す（管理画面の試算用） */
  noCache?: boolean;
  /** 設定を差し替えて試す（管理画面の試算用・保存はしない） */
  settings?: ValuationAiSettings;
};

export type Correction = {
  applied: boolean;
  /** off=補正しない／hit=調べて反映／cached=保存済みを反映／pending=時間切れで価格表（裏で調査継続）／error=失敗で価格表 */
  status: 'off' | 'hit' | 'cached' | 'pending' | 'error';
  reason: string;
  tableRetail: number;
  marketMid?: number;
  confidence?: string;
  sources?: string[];
  note?: string;
  error?: string;
};

export type ValuateOutcome = { result: ValuationResult; correction: Correction; background?: Promise<unknown> };

/**
 * 査定（ハイブリッド）。サーバー専用。
 * 価格表の計算（＋BUYMOの出品データ）を土台に、相場とズレやすい車だけ相場情報で補正する。
 * 補正が間に合わない・失敗したときは価格表の金額で返す（background を after() で最後まで走らせると次回から反映）。
 */
export async function valuateHybrid(input: ValuationInput, opts: ValuateOptions = {}): Promise<ValuateOutcome> {
  const { retailEst: formulaRetail, retailBase, factors } = estimateByFormula(input);
  const [comps, trend, settings] = await Promise.all([
    gatherComparables(input), getValuationTrend(input),
    opts.settings ? Promise.resolve(opts.settings) : getValuationAiSettings().catch(() => DEFAULT_VALUATION_AI_SETTINGS),
  ]);

  // 実出品の中央値があれば、計算式とブレンドして実勢に寄せる（価格表の相場）
  let tableRetail = formulaRetail;
  if (comps.count >= 3) tableRetail = Math.round(comps.median * 0.6 + formulaRetail * 0.4);
  else if (comps.count >= 1) tableRetail = Math.round(comps.median * 0.35 + formulaRetail * 0.65);

  const tableComment = comps.count >= 3
    ? `同条件の出品${comps.count}件の実勢を反映した相場です。`
    : '出品データが少ないため、計算式ベースの参考値です。';
  const tableOutcome = (correction: Correction, background?: Promise<unknown>): ValuateOutcome => ({
    result: buildResult(tableRetail, retailBase, factors, comps, trend, 'formula', input, settings, undefined, tableComment),
    correction, background,
  });

  const check = shouldCorrect({
    maker: input.maker, makerLabel: opts.makerLabel, model: input.model, modelCustom: opts.modelCustom,
    tableRetail, compsCount: comps.count, compsMedian: comps.median,
  }, settings);
  if (!check.on || !marketAiAvailable()) {
    return tableOutcome({ applied: false, status: 'off', reason: check.on ? 'Claude APIキー未設定のため価格表のまま' : check.reason, tableRetail });
  }

  const look = await lookupKaitoriMarket({
    maker: input.maker, makerLabel: opts.makerLabel, model: input.model!, year: input.year, mileageKm: input.mileageKm,
    condition: input.condition, accident: input.accident, color: input.color,
    compsCount: comps.count, compsMedian: comps.median, tableRetail,
  }, opts.noCache ? { ...settings, cacheDays: 0 } : settings, opts.timeoutMs ?? settings.timeoutMs);

  if (look.status === 'pending') {
    return tableOutcome({ applied: false, status: 'pending', reason: check.reason, tableRetail }, look.background);
  }
  if (look.status === 'error') {
    return tableOutcome({ applied: false, status: 'error', reason: check.reason, tableRetail, error: look.error });
  }

  const m = look.estimate;
  const retail = blendMarket(tableRetail, m, settings);
  const adj = roundMan(retail - tableRetail);
  const outFactors = adj !== 0 ? [...factors, { label: '最近の中古車相場を反映', impact: adj, note: '販売価格の情報から補正' }] : factors;
  return {
    result: buildResult(retail, retailBase, outFactors, comps, trend, 'ai', input, settings, m.note || undefined, '最近の中古車相場の情報を反映した目安です。'),
    correction: {
      applied: true, status: look.cached ? 'cached' : 'hit', reason: check.reason, tableRetail,
      marketMid: m.retailMid, confidence: m.confidence, sources: m.sources, note: m.note,
    },
  };
}

/** 査定（結果だけ）。裏の相場調査はそのまま続ける（同じ車の次回から反映）。 */
export async function valuate(input: ValuationInput, opts: ValuateOptions = {}): Promise<ValuationResult> {
  const out = await valuateHybrid(input, opts);
  return out.result;
}

/** 査定履歴を保存（service role・ベストエフォート）。既存カラムのみ使用。 */
export async function logValuation(
  input: ValuationInput,
  result: ValuationResult,
  userId: string | null,
  extra: { accident?: string | null; channel?: string | null } = {},
): Promise<string | null> {
  try {
    const service = createServiceClient();
    const row = {
      maker: input.maker,
      model: input.model ?? null,
      year: input.year,
      mileage_km: input.mileageKm,
      condition: input.condition,
      price_low: result.lower,
      price_high: result.upper,
      price_est: result.est,
      source: result.source,
      reasoning: result.reasoning ?? result.marketComment ?? null,
      user_id: userId,
    };
    // 色・修復歴・チャネル（マイグレーション 20240805 未適用なら外して保存し直す）
    const more = { color: input.color ?? null, accident: extra.accident ?? null, channel: extra.channel ?? null };
    let res = await service.from('valuations').insert({ ...row, ...more }).select('id').maybeSingle();
    if (res.error && /color|accident|channel/.test(res.error.message)) {
      res = await service.from('valuations').insert(row).select('id').maybeSingle();
    }
    if (res.error) throw new Error(res.error.message);
    return (res.data as { id: string } | null)?.id ?? null;
  } catch (err) {
    console.error('[valuation] 履歴保存に失敗:', err instanceof Error ? err.message : err);
    return null;
  }
}
