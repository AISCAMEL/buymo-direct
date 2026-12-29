// 受付一覧（inquiries）で変えた状態を、元の受付の表へ反映する。お客様への自動メール・お知らせは出さない。
import { createServiceClient } from '@/lib/supabase/service';
import { validRange } from '@/lib/appraisal-display';
import { nextStatuses } from '@/lib/ops-core/types';
import { appraisalStatusFor, contactStatusFor, haishaStatusFor, omakaseStatusFor, orphanedByDelete, sourceRefs } from '@/lib/leads/source-status';
import { liveDeps, setLeadStatus } from '@/lib/leads/pipeline';
import { OPEN_STATUSES, type Lead, type LeadStatus } from '@/lib/leads/types';

type Db = ReturnType<typeof createServiceClient>;

/** @returns 反映した件数と、反映しなかった理由（画面に出す） */
export async function reflectToSources(lead: Pick<Lead, 'refs'>, status: LeadStatus, db: Db = createServiceClient()): Promise<{ updated: number; notes: string[] }> {
  const refs = sourceRefs(lead.refs);
  const notes = new Set<string>();
  let updated = 0;
  const now = new Date().toISOString();
  // 1件の申込に車が何台もまとまっているとき、どの車が成約・完了か分からないので、車の表は変えない（見送りは全部に反映）
  const cars = refs.filter((r) => r.table === 'appraisal_requests' || r.table === 'haisha_requests');
  const ambiguous = (status === 'won' || status === 'closed') && cars.length > 1;
  if (ambiguous) notes.add('お車が複数あるため、査定・廃車の一覧の状態は変えていません');

  for (const r of refs) {
    try {
      if (r.table === 'appraisal_requests') {
        if (ambiguous) continue;
        const { data } = await db.from('appraisal_requests').select('status, price_low, price_high').eq('id', r.id).maybeSingle();
        const row = data as { status: string; price_low: number | null; price_high: number | null } | null;
        const to = row && appraisalStatusFor(status, row.status, !!validRange(row.price_low, row.price_high));
        if (!row || !to) continue;
        const { error } = await db.from('appraisal_requests').update({ status: to }).eq('id', r.id).eq('status', row.status);
        if (error) throw new Error(error.message);
      } else if (r.table === 'haisha_requests') {
        if (ambiguous) continue;
        if (status === 'closed') { notes.add('入金・抹消などは廃車の一覧で更新してください'); continue; }
        const { data } = await db.from('haisha_requests').select('status').eq('id', r.id).maybeSingle();
        const cur = (data as { status: string } | null)?.status;
        const to = cur && haishaStatusFor(status, cur);
        if (!cur || !to) continue;
        const { error } = await db.from('haisha_requests').update({ status: to, updated_at: now }).eq('id', r.id).eq('status', cur);
        if (error) throw new Error(error.message);
      } else if (r.table === 'contact_messages') {
        const to = contactStatusFor(status);
        const { data, error } = await db.from('contact_messages').update({ status: to }).eq('id', r.id).neq('status', to).select('id');
        if (error) throw new Error(error.message);
        if (!data?.length) continue;
      } else {
        const { data } = await db.from('ops_applications').select('kind, status').eq('id', r.id).maybeSingle();
        const row = data as { kind: string; status: string } | null;
        if (!row || row.kind !== 'omakase') continue;
        const to = omakaseStatusFor(status, nextStatuses('omakase', row.status));
        if (!to) { if (status === 'won' || status === 'closed') notes.add('おまかせ出品の状態は「おまかせ出品」の画面で進めてください'); continue; }
        const { data: done, error } = await db.from('ops_applications').update({ status: to, updated_at: now }).eq('id', r.id).eq('status', row.status).select('id');
        if (error) throw new Error(error.message);
        if (!done?.length) continue;
        await db.from('ops_application_events').insert({ id: crypto.randomUUID(), application_id: r.id, from_status: row.status, to_status: to, note: '受付一覧から変更（お客様への通知なし）', actor: '運営', at: now });
      }
      updated++;
    } catch (e) {
      console.error(`[inquiry] ${r.table} への反映に失敗:`, e instanceof Error ? e.message : e);
      notes.add('元の受付への反映に失敗したものがあります。もう一度お試しください');
    }
  }
  return { updated, notes: [...notes] };
}

/** 元の受付をまとめて削除したとき、ほかに受付が残っていない申込を「完了」にする（督促・声かけメールを止める。記録は残す） */
export async function closeOrphanedInquiries(table: string, ids: string[]): Promise<void> {
  try {
    const deps = await liveDeps();
    if (!(await deps.store.ready())) return;
    const set = new Set(ids);
    for (const l of await deps.store.listLeads(OPEN_STATUSES, 1000)) if (orphanedByDelete(l.refs, table, set)) await setLeadStatus(l.id, 'closed', deps);
  } catch (e) { console.error('[inquiry] 削除後の整理に失敗:', e instanceof Error ? e.message : e); }
}
