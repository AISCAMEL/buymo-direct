// 本部の操作：専用画面に出す内容（金額・期限・書類）の保存と、段階の更新。権限の確認と監査の記録は呼び出し側（app/admin/deals/actions.ts）で行う。
import { afterStatusChange, type Deps } from '@/lib/leads/pipeline';
import type { Lead, LeadStatus } from '@/lib/leads/types';
import { SET_STAGES, cleanDealInput, dealRecord, type DealRecord, type SetStage } from '@/lib/deal/core';

export type DealSave = { ok: true; before: { status: LeadStatus; deal: DealRecord }; after: { status: LeadStatus; deal: DealRecord }; lead: Lead; statusChanged: boolean } | { ok: false; error: string };
const CONFLICT = 'ほかの操作で内容が変わっています。画面を開き直してから、もう一度お試しください';
const BLOCKED = (l: Lead) => l.kind !== 'kaitori' || !!l.followups?.blocked;

/** 金額・期限・書類・連絡事項を保存する（段階は変えない・お客様への通知もしない）。rev は画面を開いたときの更新日時 */
export async function saveDealInput(deps: Deps, id: string, rev: string, raw: Record<string, unknown>): Promise<DealSave> {
  const lead = await deps.store.getLead(id);
  if (!lead || BLOCKED(lead)) return { ok: false, error: '対象の申込が見つかりません' };
  if (lead.updated_at !== rev) return { ok: false, error: CONFLICT };
  const c = cleanDealInput(raw);
  if (!c.ok) return c;
  const before = dealRecord(lead);
  const deal: DealRecord = { ...before, ...c.patch };
  if (!(await deps.store.updateLeadIf(id, rev, { followups: { ...lead.followups, deal } }, deps.now()))) return { ok: false, error: CONFLICT };
  return { ok: true, before: { status: lead.status, deal: before }, after: { status: lead.status, deal }, lead, statusChanged: false };
}

/** 段階を進める・戻す。申込の一元管理の状態も合わせる（契約・引渡し・支払い＝成約、完了＝完了） */
export async function moveDealStage(deps: Deps, id: string, rev: string, stage: SetStage): Promise<DealSave> {
  if (!SET_STAGES.includes(stage)) return { ok: false, error: '段階を選んでください' };
  const lead = await deps.store.getLead(id);
  if (!lead || BLOCKED(lead)) return { ok: false, error: '対象の申込が見つかりません' };
  if (lead.updated_at !== rev) return { ok: false, error: CONFLICT };
  const now = deps.now();
  const at = now.toISOString();
  const before = dealRecord(lead);
  const status: LeadStatus = stage === 'done' ? 'closed' : 'won';
  const statusChanged = lead.status !== status;
  if (!statusChanged && before.stage === stage && Date.parse(before.stage_at ?? '') >= Date.parse(lead.status_at)) return { ok: false, error: 'すでにその段階です' };
  const deal: DealRecord = { ...before, stage, stage_at: at };
  const patch: Partial<Lead> = { followups: { ...lead.followups, deal }, ...(statusChanged ? { status, status_at: at } : {}) };
  if (!(await deps.store.updateLeadIf(id, rev, patch, now))) return { ok: false, error: CONFLICT };
  if (statusChanged) await afterStatusChange(lead, status, deps);
  return { ok: true, before: { status: lead.status, deal: before }, after: { status, deal }, lead, statusChanged };
}
