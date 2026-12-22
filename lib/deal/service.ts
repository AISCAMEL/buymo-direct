// 契約 → 引渡し → 支払いの専用画面のデータの読み込みと、見てよい人の確認（サーバー専用・サービスロール）。
// inquiries は RLS でお客様から直接は読めない。ここで「本人か・有効なリンクか・管理者か」を確かめてから、必要な項目だけを返す。
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { boardStepOf } from '@/lib/case-status';
import { validRange } from '@/lib/appraisal-display';
import { kycStatusOf } from '@/lib/kyc-gate';
import { blockedMark } from '@/lib/leads/blocks';
import { SupabaseStore } from '@/lib/leads/store';
import type { Lead } from '@/lib/leads/types';
import { journeyConfig } from '@/lib/seller-journey/config';
import { visibleToCustomer } from '@/lib/seller-journey/service';
import {
  buildDealView, dealOwner, isTestLead, ownsDeal, signDealToken, verifyDealToken,
  type DealContract, type DealFacts, type DealOwner, type DealView, type FirstContact, type LinkPurpose,
} from '@/lib/deal/core';

type Db = ReturnType<typeof createServiceClient>;
export const isDealId = (v: string): boolean => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const siteUrl = (): string => (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://buymo.me').replace(/\/$/, '');

export function dealSecret(): string | null {
  const s = process.env.DEAL_LINK_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  return s ? `deal-link:${s}` : null;
}
/** リンクの鍵は本人のメールにひもづける（メールが変わったら前のリンクは使えない） */
const bindOf = (lead: Pick<Lead, 'email_norm' | 'phone_norm'>) => lead.email_norm ?? lead.phone_norm ?? '';
export function dealToken(purpose: LinkPurpose, lead: Pick<Lead, 'id' | 'email_norm' | 'phone_norm'>, expiresAt: Date): string | null {
  const s = dealSecret();
  return s ? signDealToken(purpose, lead.id, bindOf(lead), s, expiresAt) : null;
}
export function checkDealToken(token: string | null | undefined, purpose: LinkPurpose, lead: Pick<Lead, 'id' | 'email_norm' | 'phone_norm'>, now = new Date()): 'ok' | 'bad' | 'expired' {
  const s = dealSecret();
  return s ? verifyDealToken(token, purpose, lead.id, bindOf(lead), s, now) : 'bad';
}

// ── 判定の材料 ───────────────────────────────────────────────────────

type ContractRow = { id: string; source_ref: string; status: DealContract['status'] | 'cancelled'; is_test: boolean; sent_at: string | null; completed_at: string | null; fields: Record<string, string>; created_at: string };
type PartyRow = { id: string; contract_id: string; user_id: string | null; identity_ok_at: string | null };
export type ContractInfo = DealContract & { party: PartyRow | null };

/** 案件ごとの買取の電子契約（取消は除く。テスト契約は導線テストの案件にだけつなぐ） */
export async function contractsForLeads(leads: Pick<Lead, 'id' | 'name' | 'summary'>[], db: Db = createServiceClient()): Promise<Map<string, ContractInfo>> {
  const out = new Map<string, ContractInfo>();
  const test = new Map(leads.map((l) => [l.id, isTestLead(l)]));
  const rows: ContractRow[] = [];
  for (let i = 0; i < leads.length; i += 80) {
    const { data, error } = await db.from('e_contracts').select('id, source_ref, status, is_test, sent_at, completed_at, fields, created_at')
      .eq('type', 'kaitori').neq('status', 'cancelled').in('source_ref', leads.slice(i, i + 80).map((l) => `inquiries:${l.id}`)).order('created_at', { ascending: false });
    if (error) throw new Error(`契約書を確認できません: ${error.message}`);
    rows.push(...((data ?? []) as ContractRow[]));
  }
  const pick = new Map<string, ContractRow>();
  for (const r of rows) {
    const id = r.source_ref.slice('inquiries:'.length);
    if (r.is_test && !test.get(id)) continue;
    const cur = pick.get(id);
    // 新しいものを優先。ただし下書きより、送付済みのものを優先
    if (!cur || (cur.status === 'draft' && r.status !== 'draft')) pick.set(id, r);
  }
  if (!pick.size) return out;
  const ids = [...pick.values()].map((r) => r.id);
  const [{ data: ps, error: pe }, { data: cs, error: ce }] = await Promise.all([
    db.from('e_contract_parties').select('id, contract_id, user_id, identity_ok_at').in('contract_id', ids).eq('role', 'seller'),
    db.from('e_contract_consents').select('contract_id, party_id').in('contract_id', ids),
  ]);
  if (pe || ce) throw new Error(`契約書を確認できません: ${(pe ?? ce)!.message}`);
  const num = (v?: string) => (v && /^\d+$/.test(v) ? Number(v) : null);
  for (const [leadId, r] of pick) {
    const party = ((ps ?? []) as PartyRow[]).find((p) => p.contract_id === r.id) ?? null;
    out.set(leadId, {
      id: r.id, status: r.status as DealContract['status'], sent_at: r.sent_at, completed_at: r.completed_at,
      price: num(r.fields?.price), deposit: num(r.fields?.deposit), pay_due_text: r.fields?.pay_due || null, handover_text: r.fields?.handover || null,
      agreed: !!party && ((cs ?? []) as { party_id: string }[]).some((c) => c.party_id === party.id), party,
    });
  }
  return out;
}

const refIds = (lead: Pick<Lead, 'refs'>, table: string) => (lead.refs ?? []).filter((r) => r.table === table && r.id).map((r) => r.id as string);

/** 最初の受付の連絡先（受付が2回以上まとまった案件で、本人を決めるため） */
export async function firstContact(lead: Pick<Lead, 'refs'>, db: Db = createServiceClient()): Promise<FirstContact> {
  const r = (lead.refs ?? []).find((x) => x.table !== 'board');
  if (!r?.id) return null;
  const from = r.table === 'appraisal_requests' || r.table === 'haisha_requests'
    ? await db.from(r.table).select('user_id, contact_email').eq('id', r.id).maybeSingle()
    : r.table === 'contact_messages' ? await db.from('contact_messages').select('user_id, contact_email:email').eq('id', r.id).maybeSingle() : null;
  if (!from || from.error || !from.data) return null;
  const d = from.data as unknown as { user_id: string | null; contact_email: string | null };
  return { userId: d.user_id, email: d.contact_email };
}
export async function ownerOf(lead: Lead, db: Db = createServiceClient()): Promise<DealOwner> {
  // 受付が1回で会員番号もあるなら、案件の記録で足りる
  if (lead.entries <= 1 && lead.user_id) return dealOwner(lead, null);
  return dealOwner(lead, await firstContact(lead, db));
}

/** 段階・次にやることを決める材料。board=false なら案件ボードを見ない（一覧など） */
export async function loadFacts(lead: Lead, o: { contract?: ContractInfo | null; board?: boolean; owner?: DealOwner } = {}, db: Db = createServiceClient()): Promise<DealFacts> {
  const owner = o.owner ?? (await ownerOf(lead, db));
  const contractP = o.contract !== undefined ? Promise.resolve(o.contract) : contractsForLeads([lead], db).then((m) => m.get(lead.id) ?? null);
  const appraisals = refIds(lead, 'appraisal_requests');
  const [contract, quote, board] = await Promise.all([
    contractP,
    // 車が何台もまとまっている申込は、どの車の金額か決められないので、いちばん新しい査定を見る
    appraisals.length ? loadQuote(appraisals, db) : Promise.resolve({ quote: null, journey: null, userId: null, id: null }),
    o.board === false ? Promise.resolve(null) : boardOf(lead),
  ]);
  let identity: DealFacts['identity'] = 'unverified';
  if (contract?.party?.identity_ok_at) identity = 'verified';
  else {
    const uid = contract?.party?.user_id ?? owner.userId;
    if (uid) identity = await kycStatusOf(db, uid);
  }
  const mine = quote.id && quote.userId && quote.userId === owner.userId;
  return { contract: contract ? strip(contract) : null, identity, quote: quote.quote, journey: quote.journey, board, appraisalPath: mine ? (quote.journey ? `/dashboard/appraisal/${quote.id}` : '/dashboard/appraisal') : null };
}
/** 案件ボードでの段階（案件ボードに登録された案件だけ） */
export const boardOf = (lead: Pick<Lead, 'refs' | 'case_id' | 'email_norm'>): Promise<DealFacts['board']> =>
  boardStepOf(lead.email_norm, [...refIds(lead, 'board'), ...(lead.case_id && !lead.case_id.startsWith('WB-') ? [lead.case_id] : [])]);
const strip = ({ party: _p, ...c }: ContractInfo): DealContract => c;

async function loadQuote(ids: string[], db: Db): Promise<{ quote: DealFacts['quote']; journey: DealFacts['journey']; userId: string | null; id: string | null }> {
  const { data, error } = await db.from('appraisal_requests').select('id, user_id, status, price_low, price_high, created_at').in('id', ids).order('created_at', { ascending: false }).limit(1);
  if (error) throw new Error(`査定を確認できません: ${error.message}`);
  const a = (data ?? [])[0] as { id: string; user_id: string | null; status: string; price_low: number | null; price_high: number | null } | undefined;
  if (!a) return { quote: null, journey: null, userId: null, id: null };
  const range = ['completed', 'won', 'closed'].includes(a.status) ? validRange(a.price_low, a.price_high) : null;
  const j = await db.from('seller_journeys').select('stage, choice, pilot, offer').eq('appraisal_id', a.id).maybeSingle();
  if (j.error && !/does not exist|schema cache/i.test(j.error.message)) throw new Error(`査定の提示を確認できません: ${j.error.message}`);
  const row = j.data as { stage: string; choice: string | null; pilot: boolean; offer: { validUntil?: string } | null } | null;
  const shown = row && visibleToCustomer(row, journeyConfig()) ? row : null;
  return {
    quote: range ? { ...range, validUntil: shown?.offer?.validUntil ?? null } : null,
    // 出品に挑戦する流れ（買取保証を使うと決めた・今すぐ買取は、買取の流れで案内する）
    journey: shown ? { choice: shown.choice, listing: shown.choice === 'challenge' && shown.stage !== 'guarantee' } : null,
    userId: a.user_id, id: a.id,
  };
}

// ── お客様の画面 ─────────────────────────────────────────────────────

export const dealCookie = (id: string) => `deal_${id.replace(/-/g, '')}`;
type SessionUser = { id: string; email?: string | null; email_confirmed_at?: string | null };
export async function sessionUser(): Promise<SessionUser | null> {
  try { return (await (await createClient()).auth.getUser()).data.user ?? null; } catch { return null; }
}

/** 車買取の案件だけを返す（廃車・お問い合わせ・ブロック済みは出さない） */
export async function loadDealLead(id: string): Promise<Lead | null> {
  if (!isDealId(id)) return null;
  const lead = await new SupabaseStore().getLead(id);
  return lead && lead.kind === 'kaitori' && !blockedMark(lead) ? lead : null;
}

/** お客様として見る：ログイン中の本人か、有効なリンクで開いた人だけ。どちらでもなければ null（案件の有無も伝えない） */
export async function loadDealForViewer(id: string): Promise<{ view: DealView; via: 'login' | 'link' } | null> {
  const lead = await loadDealLead(id);
  if (!lead) return null;
  const owner = await ownerOf(lead);
  const user = await sessionUser();
  let via: 'login' | 'link' | null = ownsDeal(owner, user) ? 'login' : null;
  if (!via && checkDealToken((await cookies()).get(dealCookie(id))?.value, 'view', lead) === 'ok') via = 'link';
  if (!via) return null;
  return { view: buildDealView(lead, await loadFacts(lead, { owner }), new Date()), via };
}

/** ログイン中の会員の案件（本人と確かめられたものだけ） */
export async function dealsOfUser(user: SessionUser): Promise<DealView[]> {
  const db = createServiceClient();
  const email = user.email_confirmed_at ? user.email?.trim().toLowerCase() : null;
  const [a, b, ap] = await Promise.all([
    db.from('inquiries').select('*').eq('kind', 'kaitori').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30),
    email ? db.from('inquiries').select('*').eq('kind', 'kaitori').eq('email_norm', email).order('created_at', { ascending: false }).limit(30) : Promise.resolve({ data: [] }),
    db.from('appraisal_requests').select('id').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20),
  ]);
  const leads = new Map<string, Lead>();
  for (const l of [...(a.data ?? []), ...(b.data ?? [])] as Lead[]) leads.set(l.id, l);
  const seen = new Set([...leads.values()].flatMap((l) => refIds(l, 'appraisal_requests')));
  const store = new SupabaseStore();
  for (const r of (ap.data ?? []) as { id: string }[]) {
    if (seen.has(r.id)) continue;
    const l = await store.findLeadByRef('appraisal_requests', r.id);
    if (l && l.kind === 'kaitori') { leads.set(l.id, l); refIds(l, 'appraisal_requests').forEach((x) => seen.add(x)); }
  }
  const out: DealView[] = [];
  for (const l of [...leads.values()].sort((x, y) => y.created_at.localeCompare(x.created_at)).slice(0, 20)) {
    if (blockedMark(l)) continue;
    const owner = await ownerOf(l, db);
    if (!ownsDeal(owner, user)) continue;
    out.push(buildDealView(l, await loadFacts(l, { owner, board: false }, db), new Date()));
  }
  return out;
}

/** /status で照合できた人に渡す短い期限のリンク。照合した連絡先が、案件の本人のものと確かめられたときだけ */
export async function dealLinkAfterLookup(leadId: string, proof: { email?: string; phone?: string }): Promise<string | null> {
  const lead = await loadDealLead(leadId);
  if (!lead) return null;
  const ok = proof.email
    ? (await ownerOf(lead)).email === proof.email.trim().toLowerCase()
    // 受付番号＋電話番号での照合：ほかの申込がまとまっている案件は、電話番号だけでは本人と決めない
    : !!proof.phone && lead.entries <= 1 && lead.phone_norm === proof.phone;
  if (!ok) return null;
  const t = dealToken('view', lead, new Date(Date.now() + 12 * 3600_000));
  return t ? `/deal/${lead.id}/open?t=${t}` : null;
}
