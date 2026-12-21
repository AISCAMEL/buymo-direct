'use server';

import { revalidatePath } from 'next/cache';
import { adminContext, logAdminAction } from '@/lib/admin';
import { applyOp, isPipelineLead, normalizeLead, OPS, type Op, type OpInput } from '@/lib/lead-pipeline';
import { findConfirmedUserByEmail, issueDealerForLead } from './issue-dealer';

export type StepResult = { ok: boolean; error?: string };

/**
 * 加盟店・掲載店申込の段取りを1つ進める（記録・見送り・連絡つかず・再開・1つ前に戻す・ステップメールの停止/再開）。
 * 送信はしない（メール・LINE は担当が文面をコピーして送る）。例外は発行で、本人に承認のお知らせを送る。
 * 同時に別の人が更新していたら（updated_at が変わっていたら）書かずにエラーを返す。
 */
export async function adminLeadStep(leadId: string, op: Op, input: OpInput = {}): Promise<StepResult> {
  const ctx = await adminContext();
  if (!ctx) return { ok: false, error: '管理者としてログインしてください。' };
  if (!OPS.includes(op)) return { ok: false, error: 'この操作はできません。' };

  const { data: row, error: readErr } = await ctx.supabase.from('dealer_leads').select('*').eq('id', leadId).maybeSingle();
  if (readErr) return { ok: false, error: `読み込めませんでした：${readErr.message}` };
  if (!row) return { ok: false, error: '申込が見つかりません。' };
  const raw = row as Record<string, unknown>;
  if (!('stage' in raw)) return { ok: false, error: 'データベースの更新（マイグレーション 20240812_dealer_lead_pipeline.sql）がまだのため、段階を保存できません。' };
  if (!isPipelineLead(raw.business_type_wish as string | null, raw.source as string | null)) return { ok: false, error: 'この申込（プロ・相談）は段取りの対象外です。' };

  let lead = normalizeLead(raw);
  const now = new Date();
  let input2: OpInput = input;
  let linkedUserId: string | null = null;

  if (op === 'issue') {
    // 未ログインで申し込んだ方は、メールアドレス（確認済み）が一致する会員とつなぐ
    if (!lead.user_id && lead.stage === 'issue' && !lead.side_state) {
      const found = await findConfirmedUserByEmail(raw.email as string | null);
      if (!found.ok) return found;
      linkedUserId = found.userId;
      lead = { ...lead, user_id: linkedUserId };
    }
    // 先に段階・会員登録を確かめてから、加盟店を作る
    const dry = applyOp(lead, op, input, now, ctx.userId);
    if (!dry.ok) return dry;
    const issued = await issueDealerForLead({ ...raw, user_id: lead.user_id });
    if (!issued.ok) return { ok: false, error: issued.error };
    input2 = { ...input, dealer_id: issued.dealerId };
  }

  const res = applyOp(lead, op, input2, now, ctx.userId);
  if (!res.ok) return res;

  const { data: updated, error } = await ctx.supabase
    .from('dealer_leads')
    .update({ ...res.patch, ...(linkedUserId ? { user_id: linkedUserId } : {}), updated_at: now.toISOString() })
    .eq('id', leadId)
    .eq('updated_at', raw.updated_at as string)
    .select('id');
  if (error) return { ok: false, error: `保存できませんでした：${error.message}` };
  if (!updated || updated.length === 0) return { ok: false, error: 'ほかの操作で先に更新されました。画面を読み込み直してから、もう一度お試しください。' };

  await logAdminAction(ctx, `lead.pipeline.${op}`, 'dealer_lead', leadId, res.log);
  revalidatePath('/admin/leads');
  return { ok: true };
}
