// 本番の DB（Supabase・service role）と送信（メール・LINE・社内メール）。テストでは使わない。
import { createServiceClient } from '@/lib/supabase/service';
import { liveTransport } from '@/lib/leads/transport';
import { auditSink } from '@/lib/leads/audit';
import type { Ctx, JourneyRepo, JourneyRow } from '@/lib/seller-journey/service';
import type { Stage } from '@/lib/seller-journey/core';

const APPRAISAL_COLS = 'id, user_id, contact_email, contact_name, maker, model, year, prefecture, photos';

export class SupabaseJourneyRepo implements JourneyRepo {
  private db() { return createServiceClient() as unknown as ReturnType<typeof createServiceClient> & { from: (t: string) => any }; }
  async ready() {
    const { error } = await (this.db() as any).from('seller_journeys').select('id').limit(1);
    return !error;
  }
  async getAppraisal(id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const { data } = await (this.db() as any).from('appraisal_requests').select(APPRAISAL_COLS).eq('id', id).maybeSingle();
    return data ?? null;
  }
  async attachUser(appraisalId: string, userId: string) {
    const { data } = await (this.db() as any).from('appraisal_requests').update({ user_id: userId }).eq('id', appraisalId).is('user_id', null).select('id');
    return Array.isArray(data) && data.length === 1;
  }
  async mirrorAppraisal(appraisalId: string, patch: Record<string, unknown>) {
    const { error } = await (this.db() as any).from('appraisal_requests').update(patch).eq('id', appraisalId);
    if (error) console.error('[seller-journey] appraisal_requests の更新に失敗:', error.message);
  }
  async getJourney(appraisalId: string) {
    const { data } = await (this.db() as any).from('seller_journeys').select('*').eq('appraisal_id', appraisalId).maybeSingle();
    return (data as JourneyRow | null) ?? null;
  }
  async getJourneyById(id: string) {
    const { data } = await (this.db() as any).from('seller_journeys').select('*').eq('id', id).maybeSingle();
    return (data as JourneyRow | null) ?? null;
  }
  async createJourney(row: Partial<JourneyRow> & { appraisal_id: string }) {
    const { data, error } = await (this.db() as any).from('seller_journeys').insert(row).select('*').maybeSingle();
    if (error) { console.error('[seller-journey] 作成に失敗:', error.message); return null; }
    return data as JourneyRow;
  }
  async updateJourney(id: string, rev: number, patch: Partial<JourneyRow>) {
    const { data, error } = await (this.db() as any).from('seller_journeys')
      .update({ ...patch, rev: rev + 1, updated_at: new Date().toISOString() }).eq('id', id).eq('rev', rev).select('id');
    if (error) { console.error('[seller-journey] 更新に失敗:', error.message); return false; }
    return Array.isArray(data) && data.length === 1;
  }
  async addOffer(appraisalId: string, snapshot: unknown, by: string | null) {
    const db = this.db() as any;
    const { data: last } = await db.from('appraisal_offers').select('version').eq('appraisal_id', appraisalId).order('version', { ascending: false }).limit(1).maybeSingle();
    const version = ((last as { version?: number } | null)?.version ?? 0) + 1;
    await db.from('appraisal_offers').update({ superseded_at: new Date().toISOString() }).eq('appraisal_id', appraisalId).is('superseded_at', null);
    const { error } = await db.from('appraisal_offers').insert({ appraisal_id: appraisalId, version, snapshot, presented_by: by && /^[0-9a-f-]{36}$/i.test(by) ? by : null });
    if (error) throw new Error(`提示の記録に失敗：${error.message}`);
    return version;
  }
  async addEvent(journeyId: string, type: string, actor: string, actorId: string | null, payload: Record<string, unknown> = {}) {
    const { error } = await (this.db() as any).from('seller_journey_events').insert({ journey_id: journeyId, type, actor, actor_id: actorId && /^[0-9a-f-]{36}$/i.test(actorId) ? actorId : null, payload });
    if (error) console.error('[seller-journey] 記録に失敗:', error.message);
  }
  async claimNotice(key: string, journeyId: string, channel: string) {
    const { error } = await (this.db() as any).from('seller_journey_notices').insert({ dedupe_key: key, journey_id: journeyId, channel });
    return !error; // 一意制約に当たった＝送信済み
  }
  async markNotice(key: string, status: string, err?: string | null) {
    await (this.db() as any).from('seller_journey_notices').update({ status, last_error: err ?? null, sent_at: status === 'sent' ? new Date().toISOString() : null }).eq('dedupe_key', key);
  }
  async noticeKeys(journeyId: string) {
    const { data } = await (this.db() as any).from('seller_journey_notices').select('dedupe_key').eq('journey_id', journeyId);
    return new Set(((data ?? []) as { dedupe_key: string }[]).map((r) => r.dedupe_key));
  }
  async activeJourneys(stages: Stage[]) {
    const { data } = await (this.db() as any).from('seller_journeys').select('*').in('stage', stages).limit(500);
    return (data ?? []) as JourneyRow[];
  }
  async saveSearch(userId: string, name: string, params: Record<string, string>) {
    const { data, error } = await (this.db() as any).from('saved_searches').insert({ user_id: userId, name, params }).select('id').maybeSingle();
    if (error) { console.error('[seller-journey] 保存した検索の作成に失敗:', error.message); return null; }
    return (data as { id: string } | null)?.id ?? null;
  }
  async userEmail(userId: string) {
    const { data } = await createServiceClient().auth.admin.getUserById(userId);
    return data?.user?.email ?? null;
  }
}

/** リンク署名の鍵（専用の値が無ければ、サーバーだけが持つ service role の鍵から作る） */
function linkSecret(): string {
  const s = process.env.SELLER_LINK_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!s) throw new Error('リンク署名の鍵がありません（SELLER_LINK_SECRET）');
  return `seller-journey:${s}`;
}

export async function liveCtx(): Promise<Ctx> {
  const { syncInquiryStatus } = await import('@/lib/leads/pipeline');
  const { createNotification } = await import('@/lib/notifications');
  return {
    repo: new SupabaseJourneyRepo(),
    now: () => new Date(),
    secret: linkSecret(),
    notify: {
      email: liveTransport.email,
      line: liveTransport.line,
      opsEmail: liveTransport.opsEmail,
      site: liveTransport.site,
      failed: (job) => auditSink.failed({ id: 'sj', lead_id: null, status: 'failed', next_attempt_at: new Date().toISOString(), sent_at: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...job }, null),
      syncStatus: (id, status) => syncInquiryStatus('appraisal_requests', id, status),
      inbox: (userId, title, body, link) => createNotification(userId, 'system', title, body, link, { line: false }),
    },
  };
}
