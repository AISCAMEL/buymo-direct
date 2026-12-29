// お客様の申込状況（/status）。照会はログインまたはメールOTPで確認した後に行う。
import { createServiceClient } from '@/lib/supabase/service';
import { DEFAULT_GAS_LEAD_URL } from '@/lib/gas-lead';
import { validRange } from '@/lib/appraisal-display';
import type { LeadStatus } from '@/lib/leads/types';
import { OMAKASE_STEPS, omakaseCar, omakaseListingId, omakaseView, publicListingUrl, type OmakaseApp, type OmakaseListing } from '@/lib/omakase';

/** 案件ボードのステージ（お客様向けの表示順） */
export const STAGES = ['新規受付', '査定中', '査定額提示', '商談中', '契約', '入金待ち', '完了'] as const;

export const STAGE_TEXT: Record<string, string> = {
  新規受付: 'お申し込みを受け付けました。担当者が内容を確認しています。',
  査定中: '担当者がお車の査定をしています。査定額は、メールとLINEでお知らせします。',
  査定額提示: '査定額をお知らせしました。ご検討のうえ、お返事をお願いします。',
  商談中: '売却の条件をご相談しています。',
  契約: 'ご契約いただきました。必要書類のご準備と、お引き取りの日程調整を進めます。',
  入金待ち: 'お車と書類を確認しました。3営業日以内にお振り込みします。',
  完了: 'お取引が完了しました。ありがとうございました。',
  見送り: '今回は見送りとなりました。またいつでもご相談ください。',
};

export type StatusCase = {
  kind: 'board' | 'site';
  id: string;
  date: string;
  stage: string;
  /** 0〜6（STAGES の位置）。見送りは -1 */
  step: number;
  title: string;
  amount?: number | null;
  range?: { low: number; high: number } | null;
  /** 受付番号（サイトの申込。例：WB-00012） */
  no?: string | null;
  /** 進み具合の段階（廃車・おまかせ出品など、買取と段階が違うもの） */
  steps?: readonly string[];
  /** いまの状況の説明（steps を使うもの） */
  text?: string;
  /** 申込の一元管理の案件（専用画面のリンクを作るため。お客様には返さない） */
  leadId?: string;
  /** 掲載した出品ページ（おまかせ出品） */
  listingUrl?: string;
  /** 契約・引渡し・支払いの専用画面 */
  dealUrl?: string;
};

export function last4(v: unknown): string {
  return String(v ?? '').replace(/[^0-9０-９]/g, '').replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0)).slice(-4);
}

export function stepOf(stage: string): number {
  if (stage === '見送り') return -1;
  const i = (STAGES as readonly string[]).indexOf(stage);
  return i >= 0 ? i : 0;
}

const SITE_STAGE: Record<string, string> = { pending: '新規受付', in_review: '査定中', completed: '査定額提示', won: '契約', lost: '見送り', closed: '完了' };

function parseJsonp(t: string): unknown {
  const s = t.trim();
  const m = s.match(/^[A-Za-z_$][\w$]*\(([\s\S]*)\)\s*;?$/);
  try { return JSON.parse(m ? m[1] : s); } catch { return null; }
}

async function gasGet(params: Record<string, string>): Promise<unknown> {
  const base = process.env.GAS_LEAD_URL ?? DEFAULT_GAS_LEAD_URL;
  if (!base || base === 'off') return null;
  const url = `${base}?${new URLSearchParams({ ...params, callback: 'cb' })}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const r = await fetch(url, { redirect: 'follow', signal: ctrl.signal, cache: 'no-store' });
    return parseJsonp(await r.text());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

type GasCase = { id?: string; date?: string; stage?: string; amount?: number | string; genre?: string; car?: { maker?: string; model?: string; year?: string | number } | null; decision?: string };

export function boardCase(c: GasCase): StatusCase | null {
  if (!c?.id) return null;
  const stage = String(c.stage || '新規受付');
  const car = c.car ? [c.car.maker, c.car.model, c.car.year ? `${c.car.year}年` : ''].filter(Boolean).join(' ') : '';
  const amount = Number(c.amount) > 0 && stepOf(stage) >= 2 ? Number(c.amount) : null;
  return { kind: 'board', id: String(c.id), date: String(c.date ?? ''), stage, step: stepOf(stage), title: car || (c.genre ? String(c.genre).split('｜')[0] : '車買取のお申し込み'), amount };
}

type SiteRow = { id: string; created_at: string; status: string; maker: string; model: string; year: number; contact_email?: string | null; contact_phone: string | null; price_low?: number | null; price_high?: number | null };

export function siteCase(r: SiteRow): StatusCase {
  // 査定完了でも金額が無い・0円・下限と上限が逆なら、金額を出さず「査定中」のまま見せる（「査定額をお知らせしました」と金額なしが食い違わないように）
  const range = ['completed', 'won', 'closed'].includes(r.status) ? validRange(r.price_low, r.price_high) : null;
  const stage = r.status === 'completed' && !range ? '査定中' : SITE_STAGE[r.status] ?? '新規受付';
  return {
    kind: 'site', id: r.id.slice(0, 8).toUpperCase(), date: r.created_at.slice(0, 10).replace(/-/g, '/'), stage, step: stepOf(stage),
    title: [r.maker, r.model && r.model !== '(未指定)' ? r.model : '', r.year ? `${r.year}年` : ''].filter(Boolean).join(' '), range,
  };
}

// ── 受付番号・その後の段階（申込の一元管理 inquiries から補う） ─────────────

export type LeadRow = { id?: string; case_id: string | null; kind: string; status: LeadStatus; summary: string | null; phone_norm: string | null; created_at: string; refs: { table: string; id: string | null; source: string; at: string }[] | null };
const LEAD_COLS = 'id, case_id, kind, status, summary, phone_norm, created_at, refs';

export function sameContact(r: { contact_email?: string | null; contact_phone: string | null }, email: string, pin: string): boolean {
  return String(r.contact_email ?? '').trim().toLowerCase() === email && last4(r.contact_phone) === pin;
}

/** 成約・見送り・完了の段階と受付番号を足す。1つの受付番号に何台かまとまっているときは、どの車の結果か決められないので番号だけ */
export function withLead(c: StatusCase, table: string, id: string, leads: LeadRow[]): StatusCase {
  const lead = leads.find((l) => (l.refs ?? []).some((r) => r.table === table && r.id === id));
  if (!lead) return c;
  const alone = (lead.refs ?? []).filter((r) => r.table === table).length === 1;
  const stage = c.steps || !alone ? null : lead.status === 'won' ? '契約' : lead.status === 'closed' ? '完了' : lead.status === 'lost' ? '見送り' : null;
  return { ...c, no: lead.case_id, ...(lead.kind === 'kaitori' && lead.id ? { leadId: lead.id } : {}), ...(stage ? { stage, step: stepOf(stage) } : {}) };
}

export const HAISHA_STEPS = ['新規受付', '確認中', '引取りの手配', '引取り完了', 'お支払い', '廃車の手続き完了'] as const;
const HAISHA_VIEW: Record<string, [number, string]> = {
  pending: [0, 'お申し込みを受け付けました。担当者が内容を確認しています。'],
  assessing: [1, '担当者がお車の状態と金額を確認しています。'],
  arranged: [2, 'お引取りの日程を調整しています。必要書類のご準備をお願いします。'],
  picked_up: [3, 'お車をお引取りしました。書類を確認のうえ、お支払いの手続きをします。'],
  paid: [4, '買取代金をお振り込みしました。廃車（抹消）の手続きを進めています。'],
  erased: [5, '廃車（抹消）の手続きが完了しました。還付金がある場合は別にご案内します。'],
  refunded: [5, '廃車（抹消）と還付金の手続きが完了しました。ありがとうございました。'],
};
type HaishaRow = { id: string; created_at: string; status: string; maker: string | null; model: string | null; year: number | null; contact_email?: string | null; contact_phone: string | null };

export function haishaCase(r: HaishaRow): StatusCase {
  const base = { kind: 'site' as const, id: r.id.slice(0, 8).toUpperCase(), date: r.created_at.slice(0, 10).replace(/-/g, '/'), title: `廃車買取：${[r.maker, r.model, r.year ? `${r.year}年` : ''].filter(Boolean).join(' ') || 'お車'}`, steps: HAISHA_STEPS };
  if (r.status === 'cancelled') return { ...base, stage: '見送り', step: -1 };
  const [step, text] = HAISHA_VIEW[r.status] ?? HAISHA_VIEW.pending;
  return { ...base, stage: HAISHA_STEPS[step], step, text };
}

export const CONTACT_STEPS = ['受付', '対応中', '完了'] as const;
/** お問い合わせ・おまかせ出品：書かれた本文は出さず、種類と進み具合だけ */
export function contactCase(l: LeadRow): StatusCase {
  const step = l.status === 'new' ? 0 : l.status === 'closed' || l.status === 'won' ? 2 : 1;
  const omakase = (l.refs ?? []).some((r) => r.table === 'ops_applications');
  return {
    kind: 'site', id: l.case_id ?? '', no: l.case_id, date: l.created_at.slice(0, 10).replace(/-/g, '/'), title: omakase ? 'おまかせ出品のお申し込み' : 'お問い合わせ',
    steps: CONTACT_STEPS, stage: l.status === 'lost' ? '見送り' : CONTACT_STEPS[step], step: l.status === 'lost' ? -1 : step,
    text: ['受け付けました。担当者が内容を確認しています。', '担当者が対応しています。メールまたはお電話でご連絡します。', '対応が完了しました。ありがとうございました。'][step],
  };
}

/** おまかせ出品：申込管理（ops_applications）の状態をそのまま見せる */
export function omakaseCase(a: OmakaseApp, caseId: string | null, listing?: OmakaseListing | null): StatusCase {
  const v = omakaseView(a.status);
  const url = publicListingUrl(listing);
  return {
    kind: 'site', id: caseId ?? `OM-${a.no}`, no: caseId ?? `OM-${a.no}`, date: a.created_at.slice(0, 10).replace(/-/g, '/'), title: `おまかせ出品：${omakaseCar(a)}`,
    steps: OMAKASE_STEPS, stage: v.stage, step: v.step, text: v.text, ...(url ? { listingUrl: url } : {}),
  };
}

/** お問い合わせとおまかせ出品の案件。申込管理が読めないときは、受付の状態だけで見せる */
async function contactCases(leads: LeadRow[], who: { userId?: string; email?: string | null }): Promise<StatusCase[]> {
  const rest = leads.filter(contactOnly);
  try {
    const { listingsOfApps, omakaseAppsFor } = await import('@/lib/omakase-db');
    const { apps, leads: owners } = await omakaseAppsFor(who);
    const listings = await listingsOfApps(apps);
    const ids = new Set(apps.map((a) => a.id));
    const has = (l: { refs: { table: string; id: string | null }[] | null }, id: string) => (l.refs ?? []).some((r) => r.table === 'ops_applications' && r.id === id);
    return [
      ...apps.map((a) => omakaseCase(a, owners.find((l) => has(l, a.id))?.case_id ?? null, listings.get(omakaseListingId(a) ?? ''))),
      ...rest.filter((l) => !(l.refs ?? []).some((r) => r.table === 'ops_applications' && r.id && ids.has(r.id))).map(contactCase),
    ];
  } catch (e) {
    console.error('[status] おまかせ出品の申込を読めませんでした:', e instanceof Error ? e.message : e);
    return rest.map(contactCase);
  }
}

/** 査定・廃車の申込を含まない案件（お問い合わせ・おまかせ出品・チャットの相談だけ） */
function contactOnly(l: LeadRow): boolean {
  return l.kind === 'contact' || !(l.refs ?? []).some((r) => r.table === 'appraisal_requests' || r.table === 'haisha_requests');
}

async function leadsByEmail(email: string): Promise<LeadRow[]> {
  try {
    const { data } = await createServiceClient().from('inquiries').select(LEAD_COLS).eq('email_norm', email).order('created_at', { ascending: false }).limit(30);
    return (data ?? []) as LeadRow[];
  } catch { return []; }
}

const HAISHA_COLS = 'id, created_at, status, maker, model, year, contact_email, contact_phone';

export type LookupResult = { ok: true; cases: StatusCase[] } | { ok: false; reason: 'input' | 'not_found' | 'badpw' };

/** Legacy direct lookup is disabled; callers must use an authenticated account or email OTP. */
export async function lookupByNumber(_noRaw: string, _telRaw: string): Promise<LookupResult> {
  return { ok: false, reason: 'badpw' };
}

/** Legacy email plus phone-suffix lookup is disabled. */
export async function lookupStatus(_emailRaw: string, _telRaw: string): Promise<LookupResult> {
  return { ok: false, reason: 'badpw' };
}

/**
 * 案件ボードでの段階（STAGES の位置）。メールで探し、案件IDが一致したものだけを見る。
 * 案件ボードに無いときは null、つながらない・読めないときは 'error'（呼び出し側は安全側に倒す）。
 */
export async function boardStepOf(email: string | null, boardIds: string[]): Promise<number | null | 'error'> {
  const base = process.env.GAS_LEAD_URL ?? DEFAULT_GAS_LEAD_URL;
  if (!email || !boardIds.length || !base || base === 'off') return null;
  const list = await gasGet({ action: 'mycase', email });
  if (!Array.isArray(list)) return 'error';
  const c = (list as GasCase[]).map(boardCase).find((x) => x && boardIds.includes(x.id));
  return c ? c.step : null;
}

/** 受付一覧の記録（refs）から、同じ申込の「案件ボードの案件」と「サイトの査定」を1件にまとめる */
export function mergeCases(board: StatusCase[], site: { appraisalId: string; c: StatusCase }[], refs: { table: string; id: string | null }[][]): StatusCase[] {
  const usedBoard = new Set<string>();
  const mergedSite = new Map<string, StatusCase>();
  for (const group of refs) {
    const b = board.filter((x) => group.some((r) => r.table === 'board' && r.id === x.id));
    const s = site.filter((x) => group.some((r) => r.table === 'appraisal_requests' && r.id === x.appraisalId));
    // 1件ずつ対応しているときだけまとめる（車が複数ある申込は、どちらの進み具合か分からないので両方出す）
    if (b.length !== 1 || s.length !== 1 || usedBoard.has(b[0].id) || mergedSite.has(s[0].appraisalId)) continue;
    const [bc, sc] = [b[0], s[0].c];
    const lead = sc.step < 0 ? sc : bc.step < 0 ? bc : bc.step > sc.step ? bc : sc; // 進んでいるほうを見せる
    usedBoard.add(bc.id);
    mergedSite.set(s[0].appraisalId, { ...sc, kind: 'board', id: bc.id, stage: lead.stage, step: lead.step, range: sc.range, amount: sc.range ? null : bc.amount ?? null });
  }
  return [...board.filter((x) => !usedBoard.has(x.id)), ...site.map((x) => mergedSite.get(x.appraisalId) ?? x.c)];
}

/** メールOTPを確認した後にのみ呼び出す。メールが一致する申込だけを返す。 */
export async function lookupVerifiedEmail(emailRaw: string): Promise<StatusCase[]> {
  const email = String(emailRaw ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return [];
  const db = createServiceClient();
  const [leads, appraisalResult, haishaResult] = await Promise.all([
    leadsByEmail(email),
    db.from('appraisal_requests')
      .select('id, created_at, status, maker, model, year, contact_email, contact_phone, price_low, price_high')
      .ilike('contact_email', email).order('created_at', { ascending: false }).limit(20),
    db.from('haisha_requests')
      .select(HAISHA_COLS).ilike('contact_email', email).order('created_at', { ascending: false }).limit(20),
  ]);
  const sameEmail = (value: string | null | undefined) => String(value ?? '').trim().toLowerCase() === email;
  const site = ((appraisalResult.data ?? []) as SiteRow[])
    .filter((r) => sameEmail(r.contact_email))
    .map((r) => ({ appraisalId: r.id, c: withLead(siteCase(r), 'appraisal_requests', r.id, leads) }));
  const haisha = ((haishaResult.data ?? []) as HaishaRow[])
    .filter((r) => sameEmail(r.contact_email))
    .map((r) => withLead(haishaCase(r), 'haisha_requests', r.id, leads));

  const list = (await gasGet({ action: 'mycase', email })) as GasCase[] | null;
  const board = (Array.isArray(list) ? list : []).map(boardCase).filter((c): c is StatusCase => !!c);
  let refs: { table: string; id: string | null }[][] = [];
  if (board.length && site.length) {
    try {
      const { data } = await db.from('inquiries').select('refs').eq('email_norm', email).order('created_at', { ascending: false }).limit(50);
      refs = ((data ?? []) as { refs: { table: string; id: string | null }[] }[]).map((x) => x.refs ?? []);
    } catch { /* 突き合わせできないときは、そのまま両方出す */ }
  }
  const contacts = await contactCases(leads, { email });
  return [...mergeCases(board, site, refs), ...haisha, ...contacts];
}

/** メールOTPで確認したアドレスに一致する未紐付け申込だけを会員へ結び付ける。 */
export async function attachVerifiedEmailToUser(userId: string, emailRaw: string): Promise<void> {
  const email = String(emailRaw ?? '').trim().toLowerCase();
  if (!userId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
  const db = createServiceClient();
  const [appraisals, haisha, leads] = await Promise.all([
    db.from('appraisal_requests').select('id, contact_email').ilike('contact_email', email).is('user_id', null),
    db.from('haisha_requests').select('id, contact_email').ilike('contact_email', email).is('user_id', null),
    db.from('inquiries').select('id').eq('email_norm', email).is('user_id', null),
  ]);
  for (const result of [appraisals, haisha, leads]) {
    if (result.error) console.error('[status] verified email account link lookup failed:', result.error.message);
  }
  const appIds = ((appraisals.data ?? []) as { id: string; contact_email?: string | null }[])
    .filter((row) => row.contact_email?.trim().toLowerCase() === email).map((row) => row.id);
  const haishaIds = ((haisha.data ?? []) as { id: string; contact_email?: string | null }[])
    .filter((row) => row.contact_email?.trim().toLowerCase() === email).map((row) => row.id);
  const leadIds = (leads.data ?? []).map((row) => row.id);
  const updates = await Promise.all([
    appIds.length
      ? db.from('appraisal_requests').update({ user_id: userId }).in('id', appIds)
      : Promise.resolve({ error: null }),
    haishaIds.length
      ? db.from('haisha_requests').update({ user_id: userId }).in('id', haishaIds)
      : Promise.resolve({ error: null }),
    leadIds.length
      ? db.from('inquiries').update({ user_id: userId }).in('id', leadIds)
      : Promise.resolve({ error: null }),
  ]);
  for (const result of updates) {
    if (result.error) console.error('[status] verified email account link failed:', result.error.message);
  }
}

/** ログイン中の会員の申込。確認済みメールと一致するゲスト申込も安全に紐付ける。 */
export async function statusForUser(userId: string, verifiedEmail?: string | null): Promise<StatusCase[]> {
  try {
    if (verifiedEmail) await attachVerifiedEmailToUser(userId, verifiedEmail);
    const db = createServiceClient();
    const [appraisalResult, haishaResult, leadResult] = await Promise.all([
      db
      .from('appraisal_requests')
      .select('id, created_at, status, maker, model, year, contact_phone, price_low, price_high')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20),
      db.from('haisha_requests').select(HAISHA_COLS).eq('user_id', userId).order('created_at', { ascending: false }).limit(20),
      db.from('inquiries').select(LEAD_COLS).eq('user_id', userId).order('created_at', { ascending: false }).limit(30),
    ]);
    const leads = ((leadResult.data ?? []) as LeadRow[]);
    const site = ((appraisalResult.data ?? []) as SiteRow[]).map((r) => withLead(siteCase(r), 'appraisal_requests', r.id, leads));
    const haisha = ((haishaResult.data ?? []) as HaishaRow[]).map((r) => withLead(haishaCase(r), 'haisha_requests', r.id, leads));
    return [...site, ...haisha, ...(await contactCases(leads, { userId, email: verifiedEmail }))];
  } catch {
    return [];
  }
}
