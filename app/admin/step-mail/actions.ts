'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { adminContext, logAdminChange } from '@/lib/admin';
import { opsEmail, sendEmail } from '@/lib/email';
import { sampleDeal } from '@/lib/deal/sample';
import { siteUrl } from '@/lib/deal/service';
import { STEPS, type MailStage } from '@/lib/step-mail/core';
import { saveStepMode } from '@/lib/step-mail/live';
import { stepMail } from '@/lib/step-mail/messages';

const back = (ok: boolean, msg: string, q = ''): never => {
  revalidatePath('/admin/step-mail');
  redirect(`/admin/step-mail?${q}r=${encodeURIComponent(`${ok ? 'ok' : 'ng'}:${msg}`)}`);
};

/** 全体を止める／再開する */
export async function setStepMode(formData: FormData): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return back(false, '管理者だけが操作できます');
  const mode = formData.get('mode') === 'on' ? 'on' : 'off';
  const err = await saveStepMode(mode).catch((e) => (e instanceof Error ? e.message : 'error'));
  if (!err) await logAdminChange(ctx, 'step_mail.mode', 'app_setting', null, null, { mode }, 'step_mail').catch(() => {});
  back(!err, err ? '設定を保存できませんでした' : mode === 'on' ? '再開しました。これから段階に入る案件だけに送ります' : '止めました。どの案件にも送りません');
}

/** 見本の文面を、運営の通知先（OPS_EMAIL）だけに送る */
export async function sendStepSample(formData: FormData): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return back(false, '管理者だけが操作できます');
  const [stage, key] = String(formData.get('step') ?? '').split(':') as [MailStage, string];
  const step = STEPS[stage]?.find((s) => s.key === key);
  const q = step ? `step=${stage}:${step.key}&` : '';
  const to = opsEmail();
  if (!step) return back(false, 'メールの種類を選んでください');
  if (!to) return back(false, '運営の通知先メール（OPS_EMAIL）が未設定です', q);
  const s = siteUrl();
  const m = stepMail(sampleDeal(stage, new Date()).view, stage, step.key, { name: '導線テスト', links: { deal: `${s}/deal/sample?stage=${stage}`, status: `${s}/status`, stop: `${s}/deal/sample?stage=${stage}` } });
  const r = await sendEmail({ to, subject: m.subject, html: m.html });
  await logAdminChange(ctx, 'step_mail.test', 'app_setting', null, null, { stage, step: step.key, ok: r.ok }, 'step_mail').catch(() => {});
  back(r.ok, r.ok ? '運営の通知先へ見本を送りました' : r.skipped ? 'メール送信が未設定です' : '送れませんでした', q);
}
