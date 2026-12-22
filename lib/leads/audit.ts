// 申込テーブル（inquiries）が本番DBにまだ無いあいだの、送信失敗の記録先（audit_logs）。
// 失敗した送信の中身を残し、管理画面と cron から再送できるようにする（黙って消えない）。
import { createServiceClient } from '@/lib/supabase/service';
import { MemoryStore } from '@/lib/leads/store';
import { processJob, type AuditSink, type Deps } from '@/lib/leads/pipeline';
import { MAX_ATTEMPTS, type Job, type Lead } from '@/lib/leads/types';

const FAILED = 'inquiry.send_failed';
const RESOLVED = 'inquiry.send_resolved';
const RETRIED = 'inquiry.send_retry_failed';

type Detail = { job: Pick<Job, 'kind' | 'dedupe_key' | 'payload' | 'attempts' | 'last_error'>; lead: Lead | null };

export const auditSink: AuditSink = {
  async failed(job, lead) {
    const detail: Detail = { job: { kind: job.kind, dedupe_key: job.dedupe_key, payload: job.payload, attempts: job.attempts, last_error: job.last_error }, lead };
    const { error } = await createServiceClient().from('audit_logs').insert({ actor_id: null, action: FAILED, target_type: 'inquiry_job', target_id: null, detail: JSON.stringify(detail) });
    if (error) console.error('[inquiry] 送信失敗の記録にも失敗:', error.message, JSON.stringify(detail).slice(0, 2000));
  },
};

export type AuditFailure = { id: string; created_at: string; kind: string; error: string | null; name: string | null; caseId: string | null; attempts: number; resolved: boolean };

export async function listAuditFailures(limit = 100): Promise<AuditFailure[]> {
  const db = createServiceClient();
  const { data } = await db.from('audit_logs').select('id, created_at, detail').eq('action', FAILED).order('created_at', { ascending: false }).limit(limit);
  const rows = (data ?? []) as { id: string; created_at: string; detail: string | null }[];
  if (!rows.length) return [];
  const { data: after } = await db.from('audit_logs').select('action, target_id').in('action', [RESOLVED, RETRIED]).in('target_id', rows.map((r) => r.id));
  const done = new Set((after ?? []).filter((a) => a.action === RESOLVED).map((a) => a.target_id as string));
  const tries = new Map<string, number>();
  for (const a of after ?? []) if (a.action === RETRIED) tries.set(a.target_id as string, (tries.get(a.target_id as string) ?? 0) + 1);
  return rows.map((r) => {
    let d: Detail | null = null; try { d = JSON.parse(r.detail ?? 'null') as Detail; } catch { /* 壊れた行 */ }
    return { id: r.id, created_at: r.created_at, kind: d?.job.kind ?? '?', error: d?.job.last_error ?? null, name: d?.lead?.name ?? null, caseId: d?.lead?.case_id ?? null, attempts: (d?.job.attempts ?? 1) + (tries.get(r.id) ?? 0), resolved: done.has(r.id) };
  });
}

/** 1件を再送。成功したら resolved を記録 */
export async function retryAuditFailure(id: string, deps: Pick<Deps, 'tx' | 'now'>): Promise<'sent' | 'failed' | 'skipped' | 'missing'> {
  const db = createServiceClient();
  const { data } = await db.from('audit_logs').select('id, detail').eq('id', id).eq('action', FAILED).maybeSingle();
  if (!data) return 'missing';
  let d: Detail;
  try { d = JSON.parse((data as { detail: string }).detail) as Detail; } catch { return 'missing'; } // 壊れた記録は再送しない
  if (!d?.job?.kind) return 'missing';
  const store = new MemoryStore(false);
  const now = deps.now();
  let leadId: string | null = null;
  if (d.lead) { const l = await store.createLead(d.lead, now); await store.updateLead(l.id, { ...d.lead, id: l.id }, now); leadId = l.id; }
  const job = await store.enqueue({ lead_id: leadId, kind: d.job.kind, dedupe_key: d.job.dedupe_key, payload: d.job.payload }, now);
  const s = await processJob(job!, { store, tx: deps.tx, now: deps.now });
  const j = (await store.getJob(job!.id))!;
  await db.from('audit_logs').insert({ actor_id: null, action: s === 'sent' || s === 'skipped' ? RESOLVED : RETRIED, target_type: 'inquiry_job', target_id: id, detail: s === 'sent' ? '再送しました' : (j.last_error ?? s) });
  return s === 'sent' ? 'sent' : s === 'skipped' ? 'skipped' : 'failed';
}

/** cron：3日以内の未解決の失敗を、合計 MAX_ATTEMPTS 回まで自動で再送 */
export async function retryAuditFailures(deps: Pick<Deps, 'tx' | 'now'>, start?: Date): Promise<{ tried: number; sent: number }> {
  const since = Math.max(deps.now().getTime() - 3 * 86_400_000, start?.getTime() ?? 0);
  const list = (await listAuditFailures(100)).filter((f) => !f.resolved && f.attempts < MAX_ATTEMPTS && new Date(f.created_at).getTime() >= since);
  let sent = 0;
  for (const f of list.slice(0, 20)) if ((await retryAuditFailure(f.id, deps)) === 'sent') sent++;
  return { tried: Math.min(list.length, 20), sent };
}
