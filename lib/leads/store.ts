// 申込の一元管理の保存先。本番は Supabase（leads・lead_outbox）、テストはメモリ。
import { createServiceClient } from '@/lib/supabase/service';
import { leadMatches, type BlockKind } from '@/lib/leads/blocks';
import { caseIdFor, DEDUPE_DAYS, isDeletedLead, OPEN_STATUSES, type Job, type JobKind, type Lead, type LeadStatus } from '@/lib/leads/types';

export interface LeadStore {
  ready(): Promise<boolean>;
  /** 同じお客様の、まだ終わっていない案件（電話かメールが一致・期間内） */
  findOpen(phone: string | null, email: string | null, kind: string, now: Date, match?: (l: Lead) => boolean): Promise<Lead | null>;
  createLead(l: Omit<Lead, 'id' | 'lead_no' | 'case_id' | 'created_at' | 'updated_at' | 'status_at' | 'entries' | 'followups' | 'status'>, now: Date): Promise<Lead>;
  updateLead(id: string, patch: Partial<Lead>, now: Date): Promise<void>;
  getLead(id: string): Promise<Lead | null>;
  findLeadByRef(table: string, id: string): Promise<Lead | null>;
  /** 削除済み（論理削除）は含めない */
  listLeads(statuses: LeadStatus[] | null, limit: number): Promise<Lead[]>;
  /** 削除済み（論理削除）だけ（新しい順・戻すための一覧） */
  listDeletedLeads(limit: number): Promise<Lead[]>;
  /** dedupe_key が既にあれば作らず null（同じ送信は1回だけ） */
  enqueue(j: { lead_id: string | null; kind: JobKind; dedupe_key: string; payload: Record<string, unknown> }, now: Date): Promise<Job | null>;
  updateJob(id: string, patch: Partial<Job>, now: Date): Promise<void>;
  /** 読んだときから変わっていなければ更新する（ほかの人の変更を消さないため）。変わっていたら false */
  updateLeadIf(id: string, updatedAt: string, patch: Partial<Lead>, now: Date): Promise<boolean>;
  /** 送る権利を1つの処理だけが取る（同時に動いても二重に送らない）。取れなければ false */
  claimJob(job: Job, until: Date, now: Date): Promise<boolean>;
  /** 種類ごとの送信の記録（新しい順）。since はその日時より後に作った・送ったもの */
  jobsByKind(kind: JobKind, since: Date | null, limit: number): Promise<Job[]>;
  jobsForLead(leadId: string): Promise<Job[]>;
  /** since を渡すと、それより前に作った送信は含めない */
  dueJobs(now: Date, limit: number, since?: Date): Promise<Job[]>;
  listJobs(statuses: string[], limit: number): Promise<Job[]>;
  getJob(id: string): Promise<Job | null>;
  /** ブロックの印（followups.blocked）が付いた申込（新しい順） */
  listBlockedLeads(limit: number): Promise<Lead[]>;
  /** 連絡先がこの対象に当たる申込（ブロック登録の影響範囲の表示用・新しい順） */
  listLeadsMatching(kind: BlockKind, value: string, limit: number): Promise<Lead[]>;
}

// ── メモリ（テスト用） ────────────────────────────────────────────────

export class MemoryStore implements LeadStore {
  leads: Lead[] = [];
  jobs: Job[] = [];
  private seq = 0;
  /** assignCaseId=false：サイトの受付番号を振らない（申込テーブルが無いときの一時的な処理用） */
  constructor(private assignCaseId = true) {}
  async ready() { return true; }
  async findOpen(phone: string | null, email: string | null, kind: string, now: Date, match: (l: Lead) => boolean = () => true) {
    const since = now.getTime() - DEDUPE_DAYS * 86_400_000;
    return [...this.leads].reverse().find((l) => !isDeletedLead(l) && l.kind === kind && OPEN_STATUSES.includes(l.status) && new Date(l.created_at).getTime() >= since &&
      ((phone && l.phone_norm === phone) || (email && l.email_norm === email)) && match(l)) ?? null;
  }
  async createLead(l: Parameters<LeadStore['createLead']>[0], now: Date) {
    const no = ++this.seq;
    const row: Lead = { ...l, id: `lead-${no}`, lead_no: no, case_id: this.assignCaseId ? caseIdFor(no) : null, status: 'new', entries: 1, followups: {}, status_at: now.toISOString(), created_at: now.toISOString(), updated_at: now.toISOString() };
    this.leads.push(row);
    return row;
  }
  async updateLead(id: string, patch: Partial<Lead>, now: Date) {
    if (patch.case_id && this.leads.some((x) => x.id !== id && x.case_id === patch.case_id)) throw new Error('duplicate key value violates unique constraint (case_id)');
    const l = this.leads.find((x) => x.id === id); if (l) Object.assign(l, patch, { updated_at: now.toISOString() });
  }
  async getLead(id: string) { return this.leads.find((x) => x.id === id) ?? null; }
  async findLeadByRef(table: string, id: string) { return this.leads.find((l) => l.refs.some((r) => r.table === table && r.id === id)) ?? null; }
  async listLeads(statuses: LeadStatus[] | null, limit: number) { return this.leads.filter((l) => !isDeletedLead(l) && (!statuses || statuses.includes(l.status))).slice(-limit).reverse(); }
  async listDeletedLeads(limit: number) { return this.leads.filter(isDeletedLead).slice(-limit).reverse(); }
  async enqueue(j: Parameters<LeadStore['enqueue']>[0], now: Date) {
    if (this.jobs.some((x) => x.dedupe_key === j.dedupe_key)) return null;
    const row: Job = { id: `job-${this.jobs.length + 1}`, ...j, status: 'pending', attempts: 0, next_attempt_at: now.toISOString(), last_error: null, sent_at: null, created_at: now.toISOString(), updated_at: now.toISOString() };
    this.jobs.push(row);
    return row;
  }
  async updateJob(id: string, patch: Partial<Job>, now: Date) { const j = this.jobs.find((x) => x.id === id); if (j) Object.assign(j, patch, { updated_at: now.toISOString() }); }
  async updateLeadIf(id: string, updatedAt: string, patch: Partial<Lead>, now: Date) {
    const l = this.leads.find((x) => x.id === id);
    if (!l || l.updated_at !== updatedAt) return false;
    Object.assign(l, patch, { updated_at: new Date(Math.max(now.getTime(), Date.parse(updatedAt) + 1)).toISOString() });
    return true;
  }
  async claimJob(job: Job, until: Date, now: Date) {
    const j = this.jobs.find((x) => x.id === job.id);
    if (!j || (j.status !== 'pending' && j.status !== 'failed') || j.next_attempt_at !== job.next_attempt_at || j.attempts !== job.attempts) return false;
    Object.assign(j, { next_attempt_at: until.toISOString(), updated_at: now.toISOString() });
    return true;
  }
  async jobsByKind(kind: JobKind, since: Date | null, limit: number) {
    return this.jobs.filter((j) => j.kind === kind && (!since || new Date(j.sent_at ?? j.created_at) >= since || new Date(j.created_at) >= since)).slice(-limit).reverse();
  }
  async jobsForLead(leadId: string) { return this.jobs.filter((j) => j.lead_id === leadId); }
  // DB と同じく、取り出した時点の写しを返す（同時に動く2つの処理が、互いの変更を見てしまわないように）
  async dueJobs(now: Date, limit: number, since?: Date) { return this.jobs.filter((j) => (!since || new Date(j.created_at) >= since) && (j.status === 'pending' || j.status === 'failed') && new Date(j.next_attempt_at) <= now).slice(0, limit).map((j) => ({ ...j })); }
  async listJobs(statuses: string[], limit: number) { return this.jobs.filter((j) => statuses.includes(j.status)).slice(-limit).reverse(); }
  async getJob(id: string) { return this.jobs.find((j) => j.id === id) ?? null; }
  async listBlockedLeads(limit: number) { return this.leads.filter((l) => !isDeletedLead(l) && !!(l.followups as Record<string, unknown>)?.blocked).slice(-limit).reverse(); }
  async listLeadsMatching(kind: BlockKind, value: string, limit: number) { return this.leads.filter((l) => leadMatches(l, kind, value)).slice(-limit).reverse(); }
}

// ── Supabase（本番） ─────────────────────────────────────────────────

export class SupabaseStore implements LeadStore {
  private db() { return createServiceClient(); }
  async ready() {
    try {
      const [a, b] = await Promise.all([this.db().from('inquiries').select('id').limit(1), this.db().from('inquiry_outbox').select('id').limit(1)]);
      return !a.error && !b.error;
    } catch { return false; }
  }
  async findOpen(phone: string | null, email: string | null, kind: string, now: Date, match: (l: Lead) => boolean = () => true) {
    if (!phone && !email) return null;
    const since = new Date(now.getTime() - DEDUPE_DAYS * 86_400_000).toISOString();
    const ors = [phone ? `phone_norm.eq.${phone}` : null, email ? `email_norm.eq.${email}` : null].filter(Boolean).join(',');
    const { data } = await this.db().from('inquiries').select('*').eq('kind', kind).in('status', OPEN_STATUSES).gte('created_at', since).or(ors).is('followups->deleted', null).order('created_at', { ascending: false }).limit(20);
    return ((data ?? []) as Lead[]).find((l) => !isDeletedLead(l) && match(l)) ?? null;
  }
  async createLead(l: Parameters<LeadStore['createLead']>[0], now: Date) {
    const { data, error } = await this.db().from('inquiries').insert({ ...l, status_at: now.toISOString() }).select('*').single();
    if (error) throw new Error(error.message);
    const row = data as Lead;
    const case_id = caseIdFor(row.lead_no);
    await this.db().from('inquiries').update({ case_id }).eq('id', row.id);
    return { ...row, case_id };
  }
  async updateLead(id: string, patch: Partial<Lead>, now: Date) {
    const { error } = await this.db().from('inquiries').update({ ...patch, updated_at: now.toISOString() }).eq('id', id);
    if (error) throw new Error(error.message);
  }
  async getLead(id: string) { const { data } = await this.db().from('inquiries').select('*').eq('id', id).maybeSingle(); return (data as Lead | null) ?? null; }
  async findLeadByRef(table: string, id: string) {
    // refs は jsonb なので JSON の文字列で渡す（配列のまま渡すと {[object Object]} になり、必ず見つからない）。
    // 査定・廃車・お問い合わせは今も配列のまま＝見つからない。直すと査定の「提示済み」が受付に反映され、
    // お客様への声かけメール（提示の2日後・5日後）が自動で始まるため、運用の確認をしてから直す。
    const ref = table === 'ops_applications' ? JSON.stringify([{ table, id }]) : [{ table, id }];
    const { data } = await this.db().from('inquiries').select('*').contains('refs', ref as string).order('created_at', { ascending: false }).limit(1);
    return ((data ?? [])[0] as Lead | undefined) ?? null;
  }
  async listLeads(statuses: LeadStatus[] | null, limit: number) {
    let q = this.db().from('inquiries').select('*').is('followups->deleted', null).order('created_at', { ascending: false }).limit(limit);
    if (statuses) q = q.in('status', statuses);
    const { data } = await q; return ((data ?? []) as Lead[]).filter((l) => !isDeletedLead(l));
  }
  async listDeletedLeads(limit: number) {
    const { data, error } = await this.db().from('inquiries').select('*').not('followups->deleted', 'is', null).order('updated_at', { ascending: false }).limit(limit);
    if (error) throw new Error(error.message);
    return ((data ?? []) as Lead[]).filter(isDeletedLead);
  }
  async enqueue(j: Parameters<LeadStore['enqueue']>[0], now: Date) {
    const { data, error } = await this.db().from('inquiry_outbox').insert({ ...j, next_attempt_at: now.toISOString() }).select('*').maybeSingle();
    if (error) { if (/duplicate key|unique/i.test(error.message)) return null; throw new Error(error.message); }
    return data as Job;
  }
  async updateJob(id: string, patch: Partial<Job>, now: Date) {
    const { error } = await this.db().from('inquiry_outbox').update({ ...patch, updated_at: now.toISOString() }).eq('id', id);
    if (error) throw new Error(error.message);
  }
  async updateLeadIf(id: string, updatedAt: string, patch: Partial<Lead>, now: Date) {
    const { data, error } = await this.db().from('inquiries').update({ ...patch, updated_at: now.toISOString() }).eq('id', id).eq('updated_at', updatedAt).select('id');
    if (error) throw new Error(error.message);
    return !!data?.length;
  }
  async claimJob(job: Job, until: Date, now: Date) {
    const { data, error } = await this.db().from('inquiry_outbox').update({ next_attempt_at: until.toISOString(), updated_at: now.toISOString() })
      .eq('id', job.id).in('status', ['pending', 'failed']).eq('next_attempt_at', job.next_attempt_at).eq('attempts', job.attempts).select('id');
    if (error) throw new Error(error.message);
    return !!data?.length;
  }
  async jobsByKind(kind: JobKind, since: Date | null, limit: number) {
    let q = this.db().from('inquiry_outbox').select('*').eq('kind', kind).order('created_at', { ascending: false }).limit(limit);
    if (since) q = q.or(`created_at.gte.${since.toISOString()},sent_at.gte.${since.toISOString()}`);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data ?? []) as Job[];
  }
  async jobsForLead(leadId: string) { const { data } = await this.db().from('inquiry_outbox').select('*').eq('lead_id', leadId).order('created_at'); return (data ?? []) as Job[]; }
  async dueJobs(now: Date, limit: number, since?: Date) {
    let q = this.db().from('inquiry_outbox').select('*').in('status', ['pending', 'failed']).lte('next_attempt_at', now.toISOString());
    if (since) q = q.gte('created_at', since.toISOString());
    const { data } = await q.order('next_attempt_at').limit(limit);
    return (data ?? []) as Job[];
  }
  async listJobs(statuses: string[], limit: number) {
    const { data } = await this.db().from('inquiry_outbox').select('*').in('status', statuses).order('updated_at', { ascending: false }).limit(limit);
    return (data ?? []) as Job[];
  }
  async getJob(id: string) { const { data } = await this.db().from('inquiry_outbox').select('*').eq('id', id).maybeSingle(); return (data as Job | null) ?? null; }
  async listBlockedLeads(limit: number) {
    const { data, error } = await this.db().from('inquiries').select('*').not('followups->blocked', 'is', null).is('followups->deleted', null).order('created_at', { ascending: false }).limit(limit);
    if (error) throw new Error(error.message);
    return ((data ?? []) as Lead[]).filter((l) => !isDeletedLead(l));
  }
  async listLeadsMatching(kind: BlockKind, value: string, limit: number) {
    let q = this.db().from('inquiries').select('*').order('created_at', { ascending: false }).limit(Math.min(500, limit * 5));
    // value は blocks.ts で正規化・検証済み（メール：小文字／ドメイン：英数字・点・ハイフンだけ／電話：数字だけ）
    if (kind === 'email') q = q.eq('email_norm', value);
    else if (kind === 'phone') q = q.eq('phone_norm', value);
    else q = q.or(`email_norm.ilike.%@${value},email_norm.ilike.%.${value}`);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return ((data ?? []) as Lead[]).filter((l) => leadMatches(l, kind, value)).slice(0, limit);
  }
}
