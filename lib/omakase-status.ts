// おまかせ出品の状態の変更後にそろえること（/admin/ops と /admin/omakase で共通）。
import { createNotification } from '@/lib/notifications';
import { syncInquiryStatus } from '@/lib/leads/pipeline';
import { OMAKASE_TO_LEAD } from '@/lib/leads/source-status';
import { omakaseCar, omakaseUserId, omakaseView } from '@/lib/omakase';
import { NOTIFY_ON } from '@/lib/ops-core/service';
import type { Application, OmakaseStatus } from '@/lib/ops-core/types';

/** 受付一覧の状態をそろえ、会員にはマイページのお知らせを出す（メールは setApplicationStatus が送る。LINE は送らない） */
export async function afterOmakaseStatus(app: Application): Promise<void> {
  if (app.kind !== 'omakase') return;
  await syncInquiryStatus('ops_applications', app.id, OMAKASE_TO_LEAD[app.status as OmakaseStatus]);
  const userId = omakaseUserId(app);
  if (!userId || app.is_test || !NOTIFY_ON.omakase.includes(app.status)) return;
  const v = omakaseView(app.status);
  await createNotification(userId, 'system', `おまかせ出品：${v.stage}`, `${omakaseCar(app)}：${v.text}`, '/dashboard/omakase', { line: false })
    .catch((e) => console.error('[omakase] 会員へのお知らせに失敗:', e instanceof Error ? e.message : e));
}
