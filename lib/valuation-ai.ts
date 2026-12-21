// 概算査定のハイブリッド補正（価格表の計算を土台に、相場とズレやすい車だけ Claude で補正する）。
//
// 流れ（買取）
//   1) 価格表の計算（lib/valuation.ts の estimateByFormula＋BUYMOの出品データ）で「相場の推定」を出す … いつも実行・速い
//   2) 補正の条件（shouldCorrect）に当てはまる車だけ、相場情報を集めて Claude に推定させる
//      - 相場情報：Claude の web_search（中古車の販売価格・買取相場のページ）＋BUYMOの出品データ
//      - 結果は market_estimates に保存し、同じ条件の車は保存期間中そのまま使う（速さ・費用）
//   3) 表示額 ＝ 相場の推定 × 係数 − 諸費用（係数・諸費用は管理画面 /admin/valuation-ai で変更）
//   4) 時間切れ・失敗のときは、価格表の金額で返す（補正は裏で最後まで続け、次の同じ車から使う）
//
// 廃車（haisha）は、車名が入力されたときだけ「動かない状態での買取相場（部品・輸出の需要）」を推定し、
// 価格表のその場提示額より高くなる車だけ上乗せする（下げることはしない）。
import type Anthropic from '@anthropic-ai/sdk';
import { anthropicClient } from '@/lib/ai';
import { getAppSetting, setAppSetting } from '@/lib/settings';
import { createServiceClient } from '@/lib/supabase/service';

export const SETTING_VALUATION_AI = 'valuation_ai';

export type ValuationAiSettings = {
  /** 補正を使うか（false なら常に価格表だけ） */
  enabled: boolean;
  /** 表示額 ＝ 相場の推定 × coefficient − fixedCost */
  coefficient: number;
  fixedCost: number;
  /** 表示する幅（±%） */
  spreadPct: number;
  /** お客様を待たせる上限（ミリ秒）。超えたら価格表の金額で返す */
  timeoutMs: number;
  /** 相場情報の保存期間（日） */
  cacheDays: number;
  /** 補正をかける条件 */
  alwaysCorrect: boolean;
  correctImport: boolean;
  correctUnlisted: boolean;
  /** BUYMOの出品相場と価格表が何%以上ずれたら補正するか */
  deviationPct: number;
  /** 相場とズレやすい車種（車種名に含まれていれば補正） */
  volatileModels: string[];
  /** 補正後の相場を、価格表の何倍〜何倍の範囲に収めるか（極端な値の防止） */
  minRatio: number;
  maxRatio: number;
  /** 廃車LP */
  haisha: { enabled: boolean; coefficient: number; fixedCost: number; maxUplift: number };
};

export const DEFAULT_VOLATILE_MODELS = [
  'ランドクルーザー', 'プラド', 'ジムニー', 'ハイエース', 'アルファード', 'ヴェルファイア', 'ハリアー', 'RAV4',
  'デリカ', 'GT-R', '86', 'スープラ', 'ロードスター', 'シビック', 'タイプR', 'スイフトスポーツ', 'WRX',
  'Gクラス', '911', 'ラングラー', 'ディフェンダー', 'N-VAN', 'エブリイ', 'キャリイ', 'ハイゼット', 'プロボックス',
];

export const DEFAULT_VALUATION_AI_SETTINGS: ValuationAiSettings = {
  enabled: true,
  coefficient: 0.83, // これまでの「販売相場 → 買取目安」の比率と同じ（変更しなければ表示額は今と同じ）
  fixedCost: 0,
  spreadPct: 8,
  timeoutMs: 9000,
  cacheDays: 7,
  alwaysCorrect: false,
  correctImport: true,
  correctUnlisted: true,
  deviationPct: 35,
  volatileModels: DEFAULT_VOLATILE_MODELS,
  minRatio: 0.4,
  maxRatio: 2.5,
  haisha: { enabled: true, coefficient: 0.7, fixedCost: 20000, maxUplift: 300000 },
};

const num = (v: unknown, d: number, lo: number, hi: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

/** 保存値（JSON）を、範囲を守った設定に直す。 */
export function coerceValuationAiSettings(raw: unknown): ValuationAiSettings {
  const d = DEFAULT_VALUATION_AI_SETTINGS;
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<ValuationAiSettings>;
  const h = (s.haisha && typeof s.haisha === 'object' ? s.haisha : {}) as Partial<ValuationAiSettings['haisha']>;
  const models = Array.isArray(s.volatileModels)
    ? s.volatileModels.map((m) => String(m).trim()).filter(Boolean).slice(0, 200)
    : d.volatileModels;
  const minRatio = num(s.minRatio, d.minRatio, 0.1, 1);
  return {
    enabled: s.enabled !== false,
    coefficient: num(s.coefficient, d.coefficient, 0.3, 1.2),
    fixedCost: Math.round(num(s.fixedCost, d.fixedCost, 0, 2_000_000)),
    spreadPct: num(s.spreadPct, d.spreadPct, 2, 30),
    timeoutMs: Math.round(num(s.timeoutMs, d.timeoutMs, 2000, 25000)),
    cacheDays: Math.round(num(s.cacheDays, d.cacheDays, 0, 60)),
    alwaysCorrect: !!s.alwaysCorrect,
    correctImport: s.correctImport !== false,
    correctUnlisted: s.correctUnlisted !== false,
    deviationPct: num(s.deviationPct, d.deviationPct, 5, 300),
    volatileModels: models,
    minRatio,
    maxRatio: Math.max(minRatio + 0.1, num(s.maxRatio, d.maxRatio, 1, 6)),
    haisha: {
      enabled: h.enabled !== false,
      coefficient: num(h.coefficient, d.haisha.coefficient, 0.2, 1.2),
      fixedCost: Math.round(num(h.fixedCost, d.haisha.fixedCost, 0, 1_000_000)),
      maxUplift: Math.round(num(h.maxUplift, d.haisha.maxUplift, 0, 3_000_000)),
    },
  };
}

export async function getValuationAiSettings(): Promise<ValuationAiSettings> {
  const raw = await getAppSetting(SETTING_VALUATION_AI);
  if (!raw) return DEFAULT_VALUATION_AI_SETTINGS;
  try { return coerceValuationAiSettings(JSON.parse(raw)); } catch { return DEFAULT_VALUATION_AI_SETTINGS; }
}

export async function setValuationAiSettings(s: unknown): Promise<{ ok: boolean; error?: string }> {
  return setAppSetting(SETTING_VALUATION_AI, JSON.stringify(coerceValuationAiSettings(s)));
}

/** 補正に使えるか（Claude の公式キーがあるか。web_search が要るため OpenRouter では使わない）。 */
export function marketAiAvailable(): boolean {
  return anthropicClient() !== null;
}

// ───────── 補正をかける条件 ─────────

export type CorrectionCheck = {
  maker: string;      // 価格表のメーカー区分（輸入車・その他 を含む）
  makerLabel?: string; // 実際のメーカー名（いすゞ・BMW など）
  model?: string;
  modelCustom?: boolean; // 一覧にない車種（自由入力）
  tableRetail: number;   // 価格表の計算による販売相場
  compsCount: number;    // BUYMOの出品データの件数
  compsMedian: number;
};

/** 補正をかけるか。かけるなら理由（管理画面・履歴に出す）。 */
export function shouldCorrect(c: CorrectionCheck, s: ValuationAiSettings): { on: boolean; reason: string } {
  if (!s.enabled) return { on: false, reason: '補正オフ' };
  const model = (c.model ?? '').trim();
  if (!model) return { on: false, reason: '車種が分からないため価格表のまま' };
  if (s.alwaysCorrect) return { on: true, reason: 'すべての車種で補正' };
  if (s.correctImport && c.maker === '輸入車') return { on: true, reason: '輸入車' };
  if (s.correctUnlisted && (c.modelCustom || c.maker === 'その他')) return { on: true, reason: '価格表にない車種' };
  const hit = s.volatileModels.find((m) => m && model.includes(m));
  if (hit) return { on: true, reason: `相場とズレやすい車種（${hit}）` };
  if (c.compsCount >= 3 && c.tableRetail > 0) {
    const dev = Math.abs(c.compsMedian - c.tableRetail) / c.tableRetail * 100;
    if (dev >= s.deviationPct) return { on: true, reason: `出品相場と価格表が${Math.round(dev)}%ずれている` };
  }
  return { on: false, reason: '価格表で十分' };
}

// ───────── 表示額の計算 ─────────

const roundMan = (n: number) => Math.round(n / 10000) * 10000;

/** 相場の推定 × 係数 − 諸費用 → 買取の目安（幅つき）。 */
export function buybackFromMarket(marketRetail: number, s: Pick<ValuationAiSettings, 'coefficient' | 'fixedCost' | 'spreadPct'>) {
  const est = Math.max(30_000, roundMan(marketRetail * s.coefficient - s.fixedCost));
  const k = s.spreadPct / 100;
  return {
    est,
    lower: Math.max(30_000, roundMan(est * (1 - k))),
    upper: Math.max(50_000, roundMan(est * (1 + k))),
  };
}

export type MarketEstimate = {
  retailLow: number;
  retailHigh: number;
  retailMid: number;
  buyLow: number | null;
  buyHigh: number | null;
  samples: number;
  confidence: 'high' | 'medium' | 'low';
  note: string;
  sources: string[];
};

/** Claude の推定と価格表を合わせて「相場の推定」にする（確からしさで重み付け・極端な値は範囲内に収める）。 */
export function blendMarket(tableRetail: number, m: MarketEstimate, s: Pick<ValuationAiSettings, 'minRatio' | 'maxRatio'>): number {
  const clamped = Math.min(tableRetail * s.maxRatio, Math.max(tableRetail * s.minRatio, m.retailMid));
  const w = m.confidence === 'high' && m.samples >= 3 ? 0.85 : m.confidence === 'low' || m.samples < 2 ? 0.4 : 0.65;
  return Math.round(clamped * w + tableRetail * (1 - w));
}

// ───────── 相場の調査（Claude＋web_search） ─────────

/** 相場の調査に使うモデル（未指定なら Claude Opus 5.5）。 */
export function valuationAiModel(): string {
  return process.env.VALUATION_AI_MODEL || 'claude-opus-5-5';
}

/** Claude の返答から最後の JSON を取り出して検証する。 */
export function parseMarketJson(text: string): Omit<MarketEstimate, 'sources'> | null {
  const matches = text.match(/\{[\s\S]*\}/g);
  if (!matches) return null;
  for (let i = matches.length - 1; i >= 0; i--) {
    try {
      const p = JSON.parse(matches[i]) as Record<string, unknown>;
      const lo = Number(p.retail_low), hi = Number(p.retail_high);
      if (!(lo > 0 && hi >= lo && hi < 100_000_000)) continue;
      const mid = Number(p.retail_median);
      const conf = p.confidence === 'high' || p.confidence === 'low' ? p.confidence : 'medium';
      const bl = Number(p.buy_low), bh = Number(p.buy_high);
      return {
        retailLow: Math.round(lo), retailHigh: Math.round(hi),
        retailMid: Math.round(mid >= lo && mid <= hi ? mid : (lo + hi) / 2),
        buyLow: bl > 0 ? Math.round(bl) : null, buyHigh: bh > 0 ? Math.round(bh) : null,
        samples: Math.max(0, Math.round(Number(p.sample_count) || 0)),
        confidence: conf,
        note: typeof p.note === 'string' ? p.note.slice(0, 200) : '',
      };
    } catch { /* 次の候補へ */ }
  }
  return null;
}

type AskOpts = { system: string; prompt: string; timeoutMs: number };

/** Claude に web_search 付きで聞き、本文テキストと参照URLを返す。失敗は例外。 */
async function askWithSearch({ system, prompt, timeoutMs }: AskOpts): Promise<{ text: string; sources: string[] }> {
  const client = anthropicClient();
  if (!client) throw new Error('Claude APIキーが未設定です');
  const msg = await client.beta.messages.create(
    {
      model: valuationAiModel(),
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system,
      tools: [{
        type: 'web_search_20260318', name: 'web_search', max_uses: 3,
        user_location: { type: 'approximate', country: 'JP' },
      }],
      messages: [{ role: 'user', content: prompt }],
    },
    { timeout: timeoutMs, maxRetries: 0 },
  );
  if (msg.stop_reason === 'refusal') throw new Error('回答が得られませんでした（refusal）');
  if (msg.stop_reason !== 'end_turn') throw new Error(`途中で終わりました（${msg.stop_reason}）`);
  const sources = new Set<string>();
  let text = '';
  for (const b of msg.content as Anthropic.Beta.BetaContentBlock[]) {
    if (b.type === 'text') text += b.text;
    if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) {
      for (const r of b.content) if (r.type === 'web_search_result' && r.url) sources.add(r.url);
    }
  }
  return { text, sources: [...sources].slice(0, 8) };
}

export type KaitoriMarketInput = {
  maker: string; makerLabel?: string; model: string; year: number; mileageKm: number;
  condition: string; accident?: string; color?: string;
  compsCount: number; compsMedian: number; tableRetail: number;
};

const SYSTEM_KAITORI =
  'あなたは日本の中古車相場の調査担当です。web_search で、同じ車種・近い年式と走行距離の中古車の「販売価格（店頭・ネット掲載）」と、わかれば「買取相場」を調べ、相場を推定します。' +
  '推測で数字を作らず、検索で見つけた価格を根拠にしてください。根拠が少ないときは confidence を low にします。返答は指定の JSON だけにしてください。';

export function kaitoriPrompt(i: KaitoriMarketInput): string {
  const maker = i.makerLabel && i.makerLabel !== 'その他' ? i.makerLabel : i.maker;
  return `次の車の、いまの日本の中古車相場を調べてください。
- 車: ${maker} ${i.model}
- 年式: ${i.year}年
- 走行距離: ${Math.round(i.mileageKm / 1000) * 1000}km 前後
- 状態: ${i.condition === 'excellent' ? 'とても良い' : i.condition === 'fair' ? '傷・不具合あり' : '普通'}${i.accident === 'repaired' ? '／修復歴あり' : ''}${i.color ? `／色 ${i.color}` : ''}
参考（BUYMOの社内データ）:
- 価格表の計算による販売相場: ${i.tableRetail.toLocaleString('ja-JP')}円
- BUYMOの同条件の出品: ${i.compsCount}件${i.compsMedian ? `（中央値 ${i.compsMedian.toLocaleString('ja-JP')}円）` : ''}

年式±1年・走行距離が近いものを中心に、検索は2〜3回までにしてください。修復歴ありの場合は、その分を割り引いた相場にしてください。
次の JSON だけで答えてください（金額は円の整数）:
{"retail_low": 0, "retail_high": 0, "retail_median": 0, "buy_low": null, "buy_high": null, "sample_count": 0, "confidence": "high|medium|low", "note": "根拠を60字以内で"}`;
}

export type HaishaMarketInput = { carName: string; run?: string; dispIdx: number; tableOffer: number };

const SYSTEM_HAISHA =
  'あなたは日本の廃車・事故車・不動車の買取相場の調査担当です。web_search で、その車種が「動かない・事故車・廃車の状態」でいくらで買い取られているか（部品取り・海外輸出の需要を含む）を調べます。' +
  '推測で数字を作らず、根拠が少ないときは confidence を low にします。返答は指定の JSON だけにしてください。';

export function haishaPrompt(i: HaishaMarketInput): string {
  const run = ({ nostart: 'エンジンがかからない', norun: 'エンジンはかかるが走れない', run: '自走できる', accident: '事故で大きく損傷', flood: '水没', fire: '火災' } as Record<string, string>)[i.run ?? ''] ?? '不明';
  return `次の車を、今の状態のまま業者が買い取る場合の相場を調べてください。
- 車名: ${i.carName}
- 状態: ${run}
- 参考：BUYMOの廃車の価格表でのその場提示額 ${i.tableOffer.toLocaleString('ja-JP')}円
検索は2〜3回までにしてください。次の JSON だけで答えてください（金額は円の整数。retail_* には「今の状態での買取相場」を入れます）:
{"retail_low": 0, "retail_high": 0, "retail_median": 0, "buy_low": null, "buy_high": null, "sample_count": 0, "confidence": "high|medium|low", "note": "根拠を60字以内で"}`;
}

// ───────── 保存（同じ車は保存期間中そのまま使う） ─────────

export function kaitoriCacheKey(i: Pick<KaitoriMarketInput, 'maker' | 'makerLabel' | 'model' | 'year' | 'mileageKm' | 'condition' | 'accident'>): string {
  const band = Math.floor(i.mileageKm / 20000); // 2万kmごと
  return ['kaitori', i.makerLabel || i.maker, i.model.replace(/\s+/g, ''), i.year, band, i.condition, i.accident ?? '-'].join('|').toLowerCase();
}
export function haishaCacheKey(i: Pick<HaishaMarketInput, 'carName' | 'run'>): string {
  return ['haisha', i.carName.replace(/\s+/g, ''), i.run ?? '-'].join('|').toLowerCase();
}

async function readCache(key: string, days: number): Promise<MarketEstimate | null> {
  if (days <= 0) return null;
  try {
    const since = new Date(Date.now() - days * 86_400_000).toISOString();
    const { data } = await createServiceClient().from('market_estimates').select('result').eq('key', key).gte('created_at', since).maybeSingle();
    return (data as { result: MarketEstimate } | null)?.result ?? null;
  } catch { return null; }
}
async function writeCache(key: string, kind: string, input: unknown, result: MarketEstimate): Promise<void> {
  try {
    await createServiceClient().from('market_estimates').upsert({ key, kind, input, result, created_at: new Date().toISOString() });
  } catch (err) {
    console.error('[valuation-ai] 相場の保存に失敗:', err instanceof Error ? err.message : err);
  }
}

export type MarketLookup =
  | { status: 'hit'; estimate: MarketEstimate; cached: boolean }
  | { status: 'pending'; background: Promise<unknown>; error?: undefined }
  | { status: 'error'; error: string };

/**
 * 相場を調べる。保存済みならそれを返す。調査は timeoutMs で打ち切り、間に合わなければ
 * status: 'pending'（裏で続ける Promise つき。呼び出し側は after() で最後まで走らせる）。
 */
async function lookup(kind: 'kaitori' | 'haisha', key: string, input: unknown, ask: AskOpts, cacheDays: number): Promise<MarketLookup> {
  const cached = await readCache(key, cacheDays);
  if (cached) return { status: 'hit', estimate: cached, cached: true };

  const job = (async () => {
    const { text, sources } = await askWithSearch({ ...ask, timeoutMs: 55_000 });
    const p = parseMarketJson(text);
    if (!p) throw new Error('相場の推定を読み取れませんでした');
    const est: MarketEstimate = { ...p, sources };
    await writeCache(key, kind, input, est);
    return est;
  })();
  job.catch((e) => console.error('[valuation-ai] 相場の調査に失敗:', e instanceof Error ? e.message : e));

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((r) => { timer = setTimeout(() => r('timeout'), ask.timeoutMs); });
  try {
    const won = await Promise.race([job, timeout]);
    if (won === 'timeout') return { status: 'pending', background: job.catch(() => null) };
    return { status: 'hit', estimate: won, cached: false };
  } catch (e) {
    return { status: 'error', error: e instanceof Error ? e.message : String(e) };
  } finally {
    clearTimeout(timer);
  }
}

export function lookupKaitoriMarket(i: KaitoriMarketInput, s: ValuationAiSettings, timeoutMs = s.timeoutMs): Promise<MarketLookup> {
  return lookup('kaitori', kaitoriCacheKey(i), i, { system: SYSTEM_KAITORI, prompt: kaitoriPrompt(i), timeoutMs }, s.cacheDays);
}

export function lookupHaishaMarket(i: HaishaMarketInput, s: ValuationAiSettings, timeoutMs = s.timeoutMs): Promise<MarketLookup> {
  return lookup('haisha', haishaCacheKey(i), i, { system: SYSTEM_HAISHA, prompt: haishaPrompt(i), timeoutMs }, s.cacheDays);
}

/** 廃車：保存済みの相場だけを読む（申込のときに、LPで見せた金額を計算し直すため。新しい調査はしない） */
export function cachedHaishaMarket(i: Pick<HaishaMarketInput, 'carName' | 'run'>, s: ValuationAiSettings): Promise<MarketEstimate | null> {
  return readCache(haishaCacheKey(i), s.cacheDays);
}

/** 廃車：相場の推定 × 係数 − 諸費用 が価格表より高ければ上乗せ（上限つき）。下げはしない。 */
export function haishaOfferFromMarket(tableOffer: number, m: MarketEstimate, h: ValuationAiSettings['haisha']): number {
  const w = m.confidence === 'high' && m.samples >= 3 ? 1 : m.confidence === 'low' || m.samples < 2 ? 0.5 : 0.8;
  const market = Math.round(m.retailMid * h.coefficient - h.fixedCost);
  const up = Math.max(0, Math.round((market - tableOffer) * w));
  return tableOffer + Math.min(h.maxUplift, Math.floor(up / 1000) * 1000);
}
