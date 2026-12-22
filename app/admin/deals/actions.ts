'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { adminContext, logAdminChange } from '@/lib/admin';
import { liveDeps, setFollowupsStopped } from '@/lib/leads/pipeline';
import { reflectToSources } from '@/lib/leads/reflect';
import { DEAL_STAGE_LABEL, type SetStage } from '@/lib/deal/core';
import { moveDealStage, saveDealInput, type DealSave } from '@/lib/deal/admin';
import { setOptout } from '@/lib/step-mail/optout';

const isId = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const back = (id: string, ok: boolean, msg: string): never => {
  revalidatePath('/admin/deals', 'layout');
  redirect(`/admin/deals${isId(id) ? `/${id}` : ''}?r=${encodeURIComponent(`${ok ? 'ok' : 'ng'}:${msg}`)}`);
};
const denied = '管理者だけが操作できます';
const failed = (e: unknown): DealSave => { console.error('[deals] 保存に失敗:', e instanceof Error ? e.message : e); return { ok: false, error: '保存できませんでした。もう一度お試しください' }; };

/** 金額・期限・書類・連絡事項を保存する */
export async function saveDeal(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const ctx = await adminContext();
  if (!ctx || !isId(id)) return back(id, false, ctx ? '操作の内容を確認できませんでした' : denied);
  const r = await saveDealInput(await liveDeps(), id, String(formData.get('rev') ?? ''), Object.fromEntries(formData)).catch(failed);
  if (r.ok) await logAdminChange(ctx, 'deal.update', 'inquiry', id, r.before, r.after).catch(() => {});
  back(id, r.ok, r.ok ? '保存しました。お客様の画面に反映されています' : r.error);
}

/** 段階を変える（元の受付の状態にも反映する） */
export async function setDealStage(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const stage = String(formData.get('stage') ?? '') as SetStage;
  const ctx = await adminContext();
  if (!ctx || !isId(id)) return back(id, false, ctx ? '操作の内容を確認できませんでした' : denied);
  const r = await moveDealStage(await liveDeps(), id, String(formData.get('rev') ?? ''), stage).catch(failed);
  let note = '';
  if (r.ok) {
    await logAdminChange(ctx, 'deal.stage', 'inquiry', id, r.before, r.after).catch(() => {});
    if (r.statusChanged) {
      const x = await reflectToSources(r.lead, r.after.status).catch(() => ({ updated: 0, notes: ['元の受付への反映に失敗しました。申込の一元管理で確認してください'] }));
      note = x.notes.map((n) => `。${n}`).join('');
      for (const p of ['/admin/inquiries', '/admin/appraisals', '/admin', '/dashboard/appraisal']) revalidatePath(p, 'layout');
    }
  }
  back(id, r.ok, r.ok ? `段階を「${DEAL_STAGE_LABEL[stage]}」にしました${note}` : r.error);
}

/** この案件の自動メール（ステップメール・声かけ）を止める／再開する */
export async function setDealMail(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const op = String(formData.get('op') ?? '');
  const ctx = await adminContext();
  if (!ctx || !isId(id)) return back(id, false, ctx ? '操作の内容を確認できませんでした' : denied);
  let ok = false;
  try {
    const deps = await liveDeps();
    if (op === 'stop' || op === 'resume') ok = await setFollowupsStopped(id, op === 'stop', deps);
    else if (op === 'optout') ok = await setOptout(id, true, 'staff', deps);
    if (ok) await logAdminChange(ctx, `deal.mail_${op}`, 'inquiry', id, null, { op }).catch(() => {});
  } catch (e) { failed(e); }
  back(id, ok, ok ? (op === 'resume' ? '自動メールを再開しました' : op === 'optout' ? 'お客様の希望による配信停止にしました' : '自動メールを止めました') : '変更はありませんでした');
}
