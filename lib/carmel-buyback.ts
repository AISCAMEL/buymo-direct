// 車買取の申込（appraisal_requests）→ カーメルシステムの本部「買取査定」（buyback_leads）への連携。
//
// 新しい環境変数・共有シークレットを作らずに連携するため、次の順で渡す：
//   1) 申込の保存後（after）、カーメルの受け口 POST /api/buyback/intake に「受付ID＋その受付ID専用の確認キー」だけを送る。
//      確認キー＝既存の SUPABASE_SERVICE_ROLE_KEY を鍵にした HMAC（鍵そのものは外に出ない・受付IDごとに違う）。
//   2) カーメルは、まだ取り込んでいない受付IDだけ、POST /api/integrations/carmel/leads に受付ID＋確認キーで問い合わせる。
//      このサイトが確認キーを照合し、合っているものだけ中身（お名前・電話・車両・概算査定額）を返す。
//   3) カーメルは受付IDから決まる id で登録するので、何度送っても二重にならない（冪等）。
// 送信に失敗してもお客様の申込は止めない（after で送る）。失敗はログに残し、次の申込の送信時と毎日の cron
// （/api/integrations/carmel/sync?scope=live）で、取り込まれていない分をまとめて再送する。
// 連携を始める前の申込（過去分）は、/api/integrations/carmel/sync?scope=backfill で件数・重複を確認（dry-run）してから取り込む。
import { isAppraisalEnded } from '@/lib/leads/source-status';
import { createHmac, timingSafeEqual } from 'node:crypto';

/** 連携の対象（買取LP と サイトの正式査定。どちらも /api/appraisal で受け付ける車買取の申込） */
export const CARMEL_SOURCES = ['kaitori_lp', 'valuation'] as const;
/** これ以降の申込は受付直後に自動で送る。これより前は「過去分」（dry-run で確認してから取り込む） */
export const CARMEL_LIVE_FROM = '2026-12-21T12:00:00Z';

/** カーメルシステムの URL（固定。別環境で試すときだけ CARMEL_SYSTEM_URL で変えられる） */
export function carmelOrigin(): string {
  const v = (process.env.CARMEL_SYSTEM_URL ?? '').trim().replace(/\/+$/, '');
  return /^https:\/\/[a-z0-9.-]+$/i.test(v) ? v : 'https://new-repository-livid-one.vercel.app';
}

const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY || null;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 受付ID専用の確認キー（40桁の16進） */
export function carmelToken(id: string, key: string | null = secret()): string | null {
  if (!key || !UUID.test(id)) return null;
  return createHmac('sha256', key).update(`carmel-buyback:v1:${id.toLowerCase()}`).digest('hex').slice(0, 40);
}

export function verifyCarmelToken(id: unknown, token: unknown, key: string | null = secret()): boolean {
  if (typeof id !== 'string' || typeof token !== 'string' || !/^[0-9a-f]{40}$/i.test(token)) return false;
  const want = carmelToken(id, key);
  if (!want) return false;
  return timingSafeEqual(Buffer.from(want), Buffer.from(token.toLowerCase()));
}

/** 過去分の取り込み（dry-run の結果を見てから実行する）の確認コード：対象の受付IDの組が変わると変わる */
export function syncConfirmCode(scope: string, ids: string[], key: string | null = secret()): string | null {
  if (!key) return null;
  return createHmac('sha256', key).update(`carmel-sync:${scope}:${[...ids].sort().join(',')}`).digest('hex').slice(0, 16);
}

/** 買取LPの走行距離（選んだ幅 → 送られる代表値）。代表値から幅の言葉に戻す */
const LP_MILEAGE: Record<number, string> = {
  5000: '1万km未満', 20000: '1〜3万km', 40000: '3〜5万km', 65000: '5〜8万km', 90000: '8〜10万km', 120000: '10万km以上',
};
export function lpMileageLabel(km: unknown): string | null {
  const n = Number(km);
  return Number.isFinite(n) ? LP_MILEAGE[n] ?? null : null;
}

const COND: Record<string, string> = { excellent: 'とても良い', good: '良い', fair: '傷・へこみあり', poor: '状態が悪い' };

/** カーメルへ返す申込の中身（カーメル側 lib/buybackBuymo.ts の BuymoLead と同じ形） */
export type CarmelLead = {
  external_id: string;
  created_at: string;
  channel: string;
  status: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  prefecture: string | null;
  maker: string | null;
  model: string | null;
  year: number | null;
  mileage_km: number | null;
  mileage_range: string | null;
  color: string | null;
  repair: string | null;
  condition: string | null;
  estimate: { low: number | null; high: number | null; mid: number | null; retail_low: number | null; retail_high: number | null; breakdown: string | null; needs_check: boolean };
  page: string | null;
  notes: string | null;
  photos: string[];
};

type Row = Record<string, unknown>;
const s = (v: unknown, max = 500) => { const t = v == null ? '' : String(v).trim(); return t && t !== '(未指定)' ? t.slice(0, max) : null; };
const n = (v: unknown) => { const x = Number(v); return v != null && v !== '' && Number.isFinite(x) && x > 0 ? Math.round(x) : null; };

/** appraisal_requests の1行（＋査定履歴 valuations）→ カーメルへ返す形 */
export function toCarmelLead(r: Row, v?: { price_est?: unknown; reasoning?: unknown } | null): CarmelLead {
  const diag = (r.diagnosis && typeof r.diagnosis === 'object' ? r.diagnosis : {}) as Record<string, unknown>;
  const notes = s(r.notes, 2000);
  const channel = String(r.source ?? '');
  const low = n(r.ai_price_low), high = n(r.ai_price_high);
  const page = s(diag.lp_page, 80) ?? (notes?.match(/【(買取LP[^】]*)】/)?.[1] ?? null);
  const photos = Array.isArray(r.photos)
    ? (r.photos as unknown[]).map((p) => (p && typeof p === 'object' ? String((p as Row).url ?? '') : String(p ?? ''))).filter((u) => /^https:\/\//.test(u)).slice(0, 20)
    : [];
  return {
    external_id: String(r.id).toLowerCase(),
    created_at: String(r.created_at ?? ''),
    channel,
    // カーメル側が知っている状態だけを返す（BUYMO の成約・見送り・完了は「査定完了」として渡す）
    status: isAppraisalEnded(s(r.status, 40)) ? 'completed' : s(r.status, 40),
    name: s(r.contact_name, 100) ?? '（お名前なし）',
    phone: s(r.contact_phone, 40),
    email: s(r.contact_email, 200),
    prefecture: s(r.prefecture, 20),
    maker: s(r.maker, 60),
    model: s(r.model, 80),
    year: n(r.year),
    mileage_km: n(r.mileage_km),
    mileage_range: s(diag.lp_mileage, 40) ?? (channel === 'kaitori_lp' ? lpMileageLabel(r.mileage_km) : null),
    color: s(r.color, 40),
    repair: s(diag.lp_repair, 40) ?? s(r.repair_detail, 60),
    condition: s(diag.lp_condition, 40) ?? COND[String(r.condition ?? '')] ?? s(r.condition, 40),
    estimate: {
      low, high,
      mid: n(v?.price_est) ?? (low && high ? Math.round((low + high) / 2) : null),
      retail_low: n(r.ai_retail_low), retail_high: n(r.ai_retail_high),
      breakdown: s(v?.reasoning, 2000),
      needs_check: (!low && !high) || /【本部確認】/.test(notes ?? ''),
    },
    page,
    notes,
    photos,
  };
}

// ── 送信 ────────────────────────────────────────────────────────────

export type CarmelResult = {
  ok: boolean; status?: number; error?: string;
  received?: number; existing?: number; created?: number; wouldCreate?: number; invalid?: number; samePhoneInCarmel?: number; tests?: number;
};

/** カーメルの受け口へ受付ID＋確認キーを送る（中身は送らない） */
export async function pushToCarmel(ids: string[], opts: { dryRun?: boolean; mode?: 'live' | 'backfill' } = {}): Promise<CarmelResult> {
  const items = ids.map((id) => ({ external_id: id, token: carmelToken(id) })).filter((i) => i.token);
  if (!items.length) return { ok: false, error: ids.length ? 'SUPABASE_SERVICE_ROLE_KEY 未設定（確認キーを作れない）' : '対象なし' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45_000);
  try {
    const res = await fetch(`${carmelOrigin()}/api/buyback/intake`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', signal: ctrl.signal,
      body: JSON.stringify({ source: 'buymo', items, dryRun: !!opts.dryRun, mode: opts.mode ?? 'live' }),
    });
    const j = (await res.json().catch(() => null)) as CarmelResult | null;
    if (!res.ok || !j || j.ok === false) return { ok: false, status: res.status, error: String(j?.error ?? `HTTP ${res.status}`).slice(0, 200) };
    return { ...j, ok: true, status: res.status };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? (e.name === 'AbortError' ? 'カーメルへの送信がタイムアウト' : e.message) : String(e) };
  } finally {
    clearTimeout(timer);
  }
}

/** 100件ずつ送って結果を合計する */
export async function pushChunks(ids: string[], opts: { dryRun?: boolean; mode?: 'live' | 'backfill' }): Promise<CarmelResult & { errors: string[] }> {
  const sum: CarmelResult & { errors: string[] } = { ok: true, received: 0, existing: 0, created: 0, wouldCreate: 0, invalid: 0, samePhoneInCarmel: 0, tests: 0, errors: [] };
  for (let i = 0; i < ids.length; i += 100) {
    const r = await pushToCarmel(ids.slice(i, i + 100), opts);
    if (!r.ok) { sum.ok = false; sum.errors.push(r.error ?? 'error'); continue; }
    for (const k of ['received', 'existing', 'created', 'wouldCreate', 'invalid', 'samePhoneInCarmel', 'tests'] as const) sum[k] = (sum[k] ?? 0) + (r[k] ?? 0);
  }
  return sum;
}

type Svc = ReturnType<typeof import('@/lib/supabase/service').createServiceClient>;

export type Scope = 'live' | 'backfill' | 'all';

/** 対象の申込（受付ID・電話・状態・受付日）。新しい順 */
export async function listForCarmel(svc: Svc, opts: { scope: Scope; id?: string | null; sinceDays?: number; max?: number }): Promise<{ id: string; contact_phone: string | null; status: string | null; created_at: string }[]> {
  const out: { id: string; contact_phone: string | null; status: string | null; created_at: string }[] = [];
  const max = opts.max ?? 5000;
  for (let from = 0; from < max; from += 1000) {
    let q = svc.from('appraisal_requests').select('id, contact_phone, status, created_at').in('source', [...CARMEL_SOURCES]);
    if (opts.id) q = q.eq('id', opts.id);
    if (opts.scope === 'live') q = q.gte('created_at', CARMEL_LIVE_FROM);
    if (opts.scope === 'backfill') q = q.lt('created_at', CARMEL_LIVE_FROM);
    if (opts.sinceDays) q = q.gte('created_at', new Date(Date.now() - opts.sinceDays * 86_400_000).toISOString());
    const { data, error } = await q.order('created_at', { ascending: false }).range(from, Math.min(from + 999, max - 1));
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as { id: string; contact_phone: string | null; status: string | null; created_at: string }[];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

/**
 * 受付直後に呼ぶ（/api/appraisal の after）。今回の申込に加え、連携開始後の直近3日で
 * まだ取り込まれていない申込もいっしょに送る（カーメル側で取り込み済みは何もしない＝再送）。失敗しても申込には影響しない。
 */
export async function notifyCarmel(appraisalId: string): Promise<CarmelResult> {
  let ids = [appraisalId];
  try {
    const { createServiceClient } = await import('@/lib/supabase/service');
    const recent = await listForCarmel(createServiceClient(), { scope: 'live', sinceDays: 3, max: 30 });
    ids = [appraisalId, ...recent.map((r) => r.id).filter((x) => x !== appraisalId)].slice(0, 31);
  } catch { /* 再送分を集められなくても今回の分は送る */ }
  const r = await pushToCarmel(ids, { mode: 'live' });
  if (!r.ok) console.error(`[carmel] 買取査定の連携に失敗（受付 ${appraisalId}・次の申込の送信時と毎日の再送で送り直します）:`, r.error);
  else console.log(`[carmel] 買取査定に連携：新規${r.created ?? 0} 取込済${r.existing ?? 0}${r.invalid ? ` 無効${r.invalid}` : ''}`);
  return r;
}
