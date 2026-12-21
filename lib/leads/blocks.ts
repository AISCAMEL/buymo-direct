// 申込のブロック（業者の営業など）。
// - ブロックの対象は「メールアドレス」「メールのドメイン」「電話番号」。登録・解除は管理画面（/admin/inquiries）から。
// - ブロック済みの相手からの申込は、記録は残す（消さない）が「見送り・ブロック済み」として受け付け、
//   自動返信・社内メール・Slack・LINE・案件ボード登録を送らない（lib/leads/pipeline.ts の intakeLead）。
// - 判定に失敗したとき（表がまだ無い・DBエラー）は、ブロックしない（お客様の申込を落とさないことを優先）。
// - フリーメール・携帯キャリアのドメインはドメイン指定でブロックできない（一般のお客様を巻き込むため）。
import { normEmail, normPhone, type Lead } from '@/lib/leads/types';

export type BlockKind = 'email' | 'domain' | 'phone';
export const BLOCK_KIND_LABEL: Record<BlockKind, string> = { email: 'メールアドレス', domain: 'ドメイン', phone: '電話番号' };

export type InquiryBlock = {
  id: string;
  kind: BlockKind;
  /** 正規化した値（メール：小文字／ドメイン：小文字・@なし／電話：数字だけ） */
  value: string;
  reason: string | null;
  source_lead_id: string | null;
  source_case_id: string | null;
  created_by: string | null;
  created_at: string;
  released_at: string | null;
  released_by: string | null;
};

/** ブロックで受け付けた申込・ブロック登録のもとになった申込に付ける印（inquiries.followups.blocked） */
export type BlockedMark = {
  block_id: string;
  kind: BlockKind;
  value: string;
  at: string;
  /** arrival＝ブロック済みの相手から届いた申込／registered＝この申込からブロックを登録した */
  via: 'arrival' | 'registered';
};

export function blockedMark(lead: Pick<Lead, 'followups'>): BlockedMark | null {
  const b = (lead.followups as Record<string, unknown> | null | undefined)?.blocked;
  return b && typeof b === 'object' ? (b as BlockedMark) : null;
}

/** ドメイン指定でブロックできないドメイン（フリーメール・携帯キャリア・自社） */
export const UNBLOCKABLE_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.co.jp', 'ymail.ne.jp', 'yahoo.com', 'icloud.com', 'me.com', 'mac.com',
  'outlook.com', 'outlook.jp', 'hotmail.com', 'hotmail.co.jp', 'live.jp', 'live.com', 'msn.com', 'aol.com', 'proton.me', 'protonmail.com',
  'docomo.ne.jp', 'ezweb.ne.jp', 'au.com', 'uqmobile.jp', 'softbank.ne.jp', 'i.softbank.jp', 'disney.ne.jp', 'ymobile.ne.jp', 'y-mobile.ne.jp',
  'rakuten.jp', 'rakumail.jp', 'povo.jp', 'ahamo.jp', 'linemo.jp',
  'nifty.com', 'biglobe.ne.jp', 'ocn.ne.jp', 'so-net.ne.jp', 'plala.or.jp', 'odn.ne.jp', 'dion.ne.jp', 'excite.co.jp', 'infoseek.jp', 'zoho.com',
  'buymo.me', 'line.noreply.buymo.me',
]);

const DOMAIN_RE = /^(?=.{3,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** メールアドレスのドメイン部分（小文字）。メールでなければ null */
export function emailDomain(email?: string | null): string | null {
  const e = normEmail(email);
  if (!e) return null;
  const d = e.slice(e.lastIndexOf('@') + 1);
  return DOMAIN_RE.test(d) ? d : null;
}

/** フリーメール等（とその下の階層）か */
export function isUnblockableDomain(domain: string): boolean {
  const d = domain.toLowerCase();
  for (const u of UNBLOCKABLE_DOMAINS) if (d === u || d.endsWith(`.${u}`)) return true;
  return false;
}

/** 入力をブロック用の値に正規化する。不正・禁止なら { error } */
export function normalizeBlockValue(kind: BlockKind, raw: string): { value: string } | { error: string } {
  const s = String(raw ?? '').trim();
  if (kind === 'email') {
    const e = normEmail(s);
    return e ? { value: e } : { error: 'メールアドレスの形ではありません' };
  }
  if (kind === 'phone') {
    const p = normPhone(s);
    return p ? { value: p } : { error: '電話番号の形ではありません' };
  }
  const d = s.toLowerCase().replace(/^https?:\/\//, '').replace(/^.*@/, '').replace(/[/?#].*$/, '').replace(/\.$/, '');
  if (!DOMAIN_RE.test(d)) return { error: 'ドメインの形ではありません' };
  if (isUnblockableDomain(d)) return { error: `${d} はフリーメール・携帯キャリア等のため、ドメインではブロックできません（メールアドレスで指定してください）` };
  return { value: d };
}

/** 申込の連絡先がブロックに当たるか（解除済みは除く）。最初に当たったものを返す */
export function matchBlock(blocks: InquiryBlock[], contact: { email?: string | null; phone?: string | null }): InquiryBlock | null {
  const email = normEmail(contact.email);
  const phone = normPhone(contact.phone);
  const domain = emailDomain(email);
  for (const b of blocks) {
    if (b.released_at) continue;
    if (b.kind === 'email' && email && b.value === email) return b;
    if (b.kind === 'phone' && phone && b.value === phone) return b;
    if (b.kind === 'domain' && domain && (domain === b.value || domain.endsWith(`.${b.value}`))) return b;
  }
  return null;
}

/** 申込（Lead）がこの対象に当たるか（影響範囲の表示用） */
export function leadMatches(lead: Pick<Lead, 'email_norm' | 'phone_norm'>, kind: BlockKind, value: string): boolean {
  return !!matchBlock([{ id: '-', kind, value, reason: null, source_lead_id: null, source_case_id: null, created_by: null, created_at: '', released_at: null, released_by: null }], { email: lead.email_norm, phone: lead.phone_norm });
}

/** 申込から選べるブロック対象（値はサーバー側で申込から作る。画面から送られた値は使わない） */
export function blockChoices(lead: Pick<Lead, 'email_norm' | 'phone_norm'>): { kind: BlockKind; value: string | null; disabled: string | null }[] {
  const email = normEmail(lead.email_norm);
  const domain = emailDomain(email);
  const phone = normPhone(lead.phone_norm);
  return [
    { kind: 'email', value: email, disabled: email ? null : 'メールアドレスがありません' },
    { kind: 'domain', value: domain, disabled: !domain ? 'メールアドレスがありません' : isUnblockableDomain(domain) ? 'フリーメール・携帯キャリアのドメインのため選べません（一般のお客様もブロックしてしまいます）' : null },
    { kind: 'phone', value: phone, disabled: phone ? null : '電話番号がありません' },
  ];
}

// ── 保存先 ───────────────────────────────────────────────────────────

export interface BlockStore {
  ready(): Promise<boolean>;
  /** 有効な（解除していない）ブロック */
  active(): Promise<InquiryBlock[]>;
  /** 解除済みも含めて新しい順 */
  list(limit: number): Promise<InquiryBlock[]>;
  /** 同じ対象が有効なら作らずにそれを返す */
  add(b: { kind: BlockKind; value: string; reason: string | null; source_lead_id: string | null; source_case_id: string | null; created_by: string | null }, now: Date): Promise<{ block: InquiryBlock; created: boolean }>;
  release(id: string, by: string | null, now: Date): Promise<boolean>;
}

export class MemoryBlockStore implements BlockStore {
  rows: InquiryBlock[] = [];
  fail = false;
  private seq = 0;
  async ready() { if (this.fail) throw new Error('blocks unavailable'); return true; }
  async active() { if (this.fail) throw new Error('blocks unavailable'); return this.rows.filter((b) => !b.released_at); }
  async list(limit: number) { return [...this.rows].reverse().slice(0, limit); }
  async add(b: Parameters<BlockStore['add']>[0], now: Date) {
    const same = this.rows.find((x) => !x.released_at && x.kind === b.kind && x.value === b.value);
    if (same) return { block: same, created: false };
    const row: InquiryBlock = { ...b, id: `blk-${++this.seq}`, created_at: now.toISOString(), released_at: null, released_by: null };
    this.rows.push(row);
    return { block: row, created: true };
  }
  async release(id: string, by: string | null, now: Date) {
    const r = this.rows.find((x) => x.id === id && !x.released_at);
    if (!r) return false;
    r.released_at = now.toISOString(); r.released_by = by;
    return true;
  }
}

export class SupabaseBlockStore implements BlockStore {
  private async db() { const { createServiceClient } = await import('@/lib/supabase/service'); return createServiceClient(); }
  async ready() {
    try { const { error } = await (await this.db()).from('inquiry_blocks').select('id').limit(1); return !error; }
    catch { return false; }
  }
  async active() {
    const { data, error } = await (await this.db()).from('inquiry_blocks').select('*').is('released_at', null).limit(1000);
    if (error) throw new Error(error.message);
    return (data ?? []) as InquiryBlock[];
  }
  async list(limit: number) {
    const { data, error } = await (await this.db()).from('inquiry_blocks').select('*').order('created_at', { ascending: false }).limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []) as InquiryBlock[];
  }
  async add(b: Parameters<BlockStore['add']>[0], now: Date) {
    const db = await this.db();
    const { data: same } = await db.from('inquiry_blocks').select('*').eq('kind', b.kind).eq('value', b.value).is('released_at', null).limit(1);
    if (same?.[0]) return { block: same[0] as InquiryBlock, created: false };
    const { data, error } = await db.from('inquiry_blocks').insert({ ...b, created_at: now.toISOString() }).select('*').single();
    if (error) throw new Error(error.message);
    return { block: data as InquiryBlock, created: true };
  }
  async release(id: string, by: string | null, now: Date) {
    const { data, error } = await (await this.db()).from('inquiry_blocks').update({ released_at: now.toISOString(), released_by: by }).eq('id', id).is('released_at', null).select('id');
    if (error) throw new Error(error.message);
    return (data ?? []).length > 0;
  }
}

/**
 * 申込の連絡先がブロック済みか。表が無い・エラーのときは null（ブロックしない＝ふだんどおり受け付ける）。
 * 申込フォーム・お問い合わせ・加盟店申込・ローン申込など、すべての入口から使う。
 */
export async function findBlock(contact: { email?: string | null; phone?: string | null }, store?: BlockStore): Promise<InquiryBlock | null> {
  if (!normEmail(contact.email) && !normPhone(contact.phone)) return null;
  try {
    const s = store ?? new SupabaseBlockStore();
    return matchBlock(await s.active(), contact);
  } catch (e) {
    console.error('[inquiry-block] ブロックの確認に失敗（ブロックせずに受け付けます）:', e instanceof Error ? e.message : e);
    return null;
  }
}
