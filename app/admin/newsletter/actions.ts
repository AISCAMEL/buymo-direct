'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { adminContext, logAdminChange } from '@/lib/admin';
import { isNewsletterCategory } from '@/lib/newsletter/core';
import { createDraft, deleteDraft, sendCampaign, sendTestMail, updateDraft } from '@/lib/newsletter/server';

const back = (ok: boolean, msg: string, id?: string): never => {
  revalidatePath('/admin/newsletter');
  const q = new URLSearchParams({ r: `${ok ? 'ok' : 'ng'}:${msg}` });
  if (id) q.set('id', id);
  redirect(`/admin/newsletter?${q.toString()}`);
};

function fields(formData: FormData) {
  const category = String(formData.get('category') ?? 'weekly');
  return {
    category: isNewsletterCategory(category) ? category : ('weekly' as const),
    subject: String(formData.get('subject') ?? ''),
    body: String(formData.get('body') ?? ''),
  };
}

/** 新しい号の下書きを作る（空欄なら週刊テンプレートを自動で入れる）。 */
export async function createNewsletterDraft(formData: FormData): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return back(false, '管理者だけが操作できます');
  const r = await createDraft({ ...fields(formData), createdBy: ctx.userId });
  if ('error' in r) return back(false, r.error);
  await logAdminChange(ctx, 'newsletter.create', 'newsletter_campaign', r.id, null, null).catch(() => {});
  back(true, '下書きを作りました。文面を確認してください', r.id);
}

/** 下書きを保存する。 */
export async function saveNewsletterDraft(formData: FormData): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return back(false, '管理者だけが操作できます');
  const id = String(formData.get('id') ?? '');
  const r = await updateDraft({ id, ...fields(formData) });
  if ('error' in r) return back(false, r.error, id);
  back(true, '保存しました', id);
}

/** 下書きを消す。 */
export async function deleteNewsletterDraft(formData: FormData): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return back(false, '管理者だけが操作できます');
  const id = String(formData.get('id') ?? '');
  const ok = await deleteDraft(id);
  if (ok) await logAdminChange(ctx, 'newsletter.delete', 'newsletter_campaign', id, null, null).catch(() => {});
  back(ok, ok ? '下書きを消しました' : '消せませんでした（送信済みの号は消せません）');
}

/** テスト送信（運営の通知先だけ）。 */
export async function sendNewsletterTest(formData: FormData): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return back(false, '管理者だけが操作できます');
  const id = String(formData.get('id') ?? '');
  const r = await sendTestMail(id);
  if ('error' in r) return back(false, r.error, id);
  await logAdminChange(ctx, 'newsletter.test', 'newsletter_campaign', id, null, { to: r.to }).catch(() => {});
  back(true, `テストメールを運営の通知先（${r.to}）だけに送りました`, id);
}

/** 本送信（購読者全員）。確認チェックが入っているときだけ。 */
export async function sendNewsletterNow(formData: FormData): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return back(false, '管理者だけが操作できます');
  const id = String(formData.get('id') ?? '');
  if (formData.get('confirm') !== 'on') {
    return back(false, '本送信する場合は「購読者全員に送ることを確認しました」にチェックを入れてください', id);
  }
  const r = await sendCampaign(id);
  if ('error' in r) return back(false, r.error, id);
  await logAdminChange(ctx, 'newsletter.send', 'newsletter_campaign', id, null, r).catch(() => {});
  back(
    r.failed === 0,
    `送信しました：成功 ${r.sent}件／失敗 ${r.failed}件${r.skipped ? `／メールアドレスなしで除外 ${r.skipped}件` : ''}`,
    id,
  );
}
