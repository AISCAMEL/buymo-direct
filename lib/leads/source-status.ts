// 受付一覧（inquiries）の状態と、元の受付（査定・廃車・お問い合わせ・おまかせ出品）の状態の対応。DBには触らない純粋な関数だけ。
import type { Lead, LeadStatus } from '@/lib/leads/types';
import type { HaishaStatus } from '@/lib/haisha-status';
import type { OmakaseStatus } from '@/lib/ops-core/types';

/** 対応が終わった査定の状態（受付一覧で成約・見送り・完了にしたとき） */
export const APPRAISAL_ENDED = ['won', 'lost', 'closed'] as const;
export const isAppraisalEnded = (s: string | null | undefined) => (APPRAISAL_ENDED as readonly string[]).includes(s ?? '');

/** 査定：null は「変えない」。提示済みの金額が、受付一覧の操作で消えないようにする */
export function appraisalStatusFor(lead: LeadStatus, current: string, hasPrice: boolean): string | null {
  let next: string | null = null;
  if (lead === 'won' || lead === 'lost' || lead === 'closed') next = lead;
  else if (isAppraisalEnded(current)) next = hasPrice ? 'completed' : lead === 'in_review' || lead === 'quoted' ? 'in_review' : 'pending';
  else if (lead === 'in_review' && current === 'pending') next = 'in_review';
  return next === current ? null : next;
}

/** 廃車：引取り・入金などの実務の状態は、廃車の画面で進める（受付一覧の「完了」では変えない） */
export function haishaStatusFor(lead: LeadStatus, current: string): HaishaStatus | null {
  const early = ['pending', 'assessing', 'cancelled'].includes(current);
  if (lead === 'lost') return ['pending', 'assessing', 'arranged'].includes(current) ? 'cancelled' : null;
  if (lead === 'won') return early ? 'arranged' : null;
  if (lead === 'closed') return null;
  if (lead === 'new') return current === 'cancelled' ? 'pending' : null;
  return current === 'pending' || current === 'cancelled' ? 'assessing' : null;
}

export function contactStatusFor(lead: LeadStatus): 'new' | 'in_progress' | 'resolved' {
  if (lead === 'new') return 'new';
  return lead === 'won' || lead === 'lost' || lead === 'closed' ? 'resolved' : 'in_progress';
}

/** おまかせ出品 → 受付一覧。掲載まで進んだら受付としては完了（未対応の督促を出さない） */
export const OMAKASE_TO_LEAD: Record<OmakaseStatus, LeadStatus> = {
  new: 'new', reviewing: 'in_review', preparing: 'in_review', listed: 'closed', sold: 'won', completed: 'closed', withdrawn: 'lost', rejected: 'lost',
};

/** 受付一覧 → おまかせ出品。進められる順番（nextStatuses）から外れる変更はしない */
export function omakaseStatusFor(lead: LeadStatus, next: string[]): OmakaseStatus | null {
  const want: Partial<Record<LeadStatus, OmakaseStatus>> = { contacted: 'reviewing', in_review: 'reviewing', quoted: 'reviewing', won: 'sold', lost: 'withdrawn', closed: 'completed' };
  const to = want[lead];
  return to && next.includes(to) ? to : null;
}

const SOURCE_TABLES = ['appraisal_requests', 'haisha_requests', 'contact_messages', 'ops_applications'] as const;
export type SourceTable = (typeof SOURCE_TABLES)[number];

/** 申込にひもづく元の受付（同じものは1回） */
export function sourceRefs(refs: Lead['refs']): { table: SourceTable; id: string }[] {
  const seen = new Set<string>();
  const out: { table: SourceTable; id: string }[] = [];
  for (const r of refs) {
    const table = (SOURCE_TABLES as readonly string[]).includes(r.table) ? (r.table as SourceTable) : null;
    if (!table || !r.id || seen.has(`${table}:${r.id}`)) continue;
    seen.add(`${table}:${r.id}`);
    out.push({ table, id: r.id });
  }
  return out;
}

/** 元の受付がすべて削除された申込（削除した ids だけで残りが無いもの） */
export function orphanedByDelete(refs: Lead['refs'], table: string, ids: Set<string>): boolean {
  const s = sourceRefs(refs);
  return s.some((r) => r.table === table && ids.has(r.id)) && s.every((r) => r.table === table && ids.has(r.id));
}
