// ステップメール・声かけメールの配信停止と再開（inquiries.followups.optout_at）。
import type { Deps } from '@/lib/leads/pipeline';

export async function setOptout(leadId: string, stop: boolean, by: 'customer' | 'staff', deps: Pick<Deps, 'store' | 'now'>): Promise<boolean> {
  for (let i = 0; i < 4; i++) {
    const lead = await deps.store.getLead(leadId);
    if (!lead) return false;
    if (!!lead.followups?.optout_at === stop) return true; // すでにその状態
    const now = deps.now();
    const { optout_at: _a, optout_by: _b, ...rest } = lead.followups ?? {};
    if (!(await deps.store.updateLeadIf(leadId, lead.updated_at, { followups: stop ? { ...rest, optout_at: now.toISOString(), optout_by: by } : rest }, now))) continue;
    if (stop) {
      for (const j of await deps.store.jobsForLead(leadId)) {
        if ((j.kind === 'step_mail' || j.kind === 'followup_email') && (j.status === 'pending' || j.status === 'failed')) await deps.store.updateJob(j.id, { status: 'skipped', last_error: 'お客様が配信停止' }, now);
      }
    }
    return true;
  }
  return false;
}
