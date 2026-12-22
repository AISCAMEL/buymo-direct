'use server';

import { createClient } from '@/lib/supabase/server';
import { after } from 'next/server';
import { alertOps } from '@/lib/ops-alert';
import { REPORT_REASONS } from '@/lib/report-reasons';
import type { ReportTarget } from '@/lib/types';

/** 通報を登録（要ログイン・本人のみ／RLS）。 */
export async function submitReport(input: {
  targetType: ReportTarget;
  targetId: string;
  reason: string;
  detail?: string;
}): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: '通報にはログインが必要です' };
  if (!['listing', 'user', 'review'].includes(input.targetType)) return { error: '通報できない対象です' };
  if (!REPORT_REASONS.includes(input.reason)) return { error: '理由を選択してください' };

  const { error } = await supabase.from('reports').insert({
    reporter_id: user.id,
    target_type: input.targetType,
    target_id: input.targetId,
    reason: input.reason,
    detail: input.detail?.trim().slice(0, 1000) || null,
    status: 'open',
  });
  if (error) return { error: '通報を送信できませんでした。時間をおいてもう一度お試しください。' };

  // 運営へ通知（本文は管理画面でだけ見る）
  const label = { listing: '出品', user: 'ユーザー', review: 'レビュー' }[input.targetType];
  after(() => alertOps(`【通報】${label} - ${input.reason}`, [`対象：${label}`, `理由：${input.reason}`], '/admin/reports'));
  return { error: null };
}
