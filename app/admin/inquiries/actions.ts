'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isAdminUser } from '@/lib/admin';
import { liveDeps, resendJob, setFollowupsStopped, setLeadStatus } from '@/lib/leads/pipeline';
import { retryAuditFailure } from '@/lib/leads/audit';
import { STATUS_LABEL, type LeadStatus } from '@/lib/leads/types';
import { inquiryResultUrl, type InquiryOutcome } from '@/lib/leads/admin-result';

const VALID: LeadStatus[] = ['new', 'contacted', 'in_review', 'quoted', 'won', 'lost', 'closed'];
const isId = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
type Outcome = InquiryOutcome;

/** 操作の結果を画面に出す（?r=…・そのカードにも）。失敗も黙らない。redirect は try の外で呼ぶ */
function show(o: Outcome, back?: FormDataEntryValue | null): never {
  revalidatePath('/admin/inquiries', 'layout');
  redirect(inquiryResultUrl(o, typeof back === 'string' ? back : null));
}
const errText = (e: unknown) => (e instanceof Error ? e.message : '不明なエラー');

async function guard(id: string): Promise<Outcome | null> {
  if (!(await isAdminUser())) return { msg: '管理者だけが操作できます', ok: false };
  if (!isId(id)) return { msg: '操作の内容を確認できませんでした', ok: false };
  return null;
}

export async function setInquiryStatus(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '') as LeadStatus;
  let o = await guard(id);
  if (!o && !VALID.includes(status)) o = { msg: '操作の内容を確認できませんでした', ok: false };
  if (!o) {
    try {
      const changed = await setLeadStatus(id, status, await liveDeps());
      o = { msg: changed ? `状態を「${STATUS_LABEL[status]}」にしました` : 'すでにその状態です（変更なし）', ok: changed, anchor: id };
    } catch (e) {
      o = { msg: `状態を変えられませんでした（${errText(e)}）`, ok: false, anchor: id };
    }
  }
  show(o, formData.get('back'));
}

export async function setInquiryFollowups(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const stop = formData.get('stop') === '1';
  let o = await guard(id);
  if (!o) {
    try {
      const changed = await setFollowupsStopped(id, stop, await liveDeps());
      o = { msg: changed ? (stop ? 'お客様への後追いメールを止めました' : '後追いメールを再開しました') : '変更はありませんでした', ok: changed, anchor: id };
    } catch (e) {
      o = { msg: `後追いの設定を変えられませんでした（${errText(e)}）`, ok: false, anchor: id };
    }
  }
  show(o, formData.get('back'));
}

const RESEND_MSG: Record<string, [string, boolean]> = {
  sent: ['再送しました', true],
  skipped: ['送る必要がなくなっていたため、送らずに完了にしました', true],
  failed: ['再送に失敗しました。時間をおいて自動でもう一度送ります', false],
  dead: ['再送に失敗しました（要確認）。宛先や設定を確認してください', false],
  pending: ['送信待ちに戻しました', true],
  missing: ['対象の記録が見つかりませんでした', false],
};

export async function resendInquiryJob(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  let o = await guard(id);
  if (!o) {
    try {
      const [msg, ok] = RESEND_MSG[(await resendJob(id, await liveDeps())) ?? 'missing'] ?? RESEND_MSG.missing;
      o = { msg, ok };
    } catch (e) {
      o = { msg: `再送できませんでした（${errText(e)}）`, ok: false };
    }
  }
  show(o);
}

export async function resendAuditFailure(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  let o = await guard(id);
  if (!o) {
    try {
      const [msg, ok] = RESEND_MSG[await retryAuditFailure(id, await liveDeps())] ?? RESEND_MSG.missing;
      o = { msg, ok };
    } catch (e) {
      o = { msg: `再送できませんでした（${errText(e)}）`, ok: false };
    }
  }
  show(o);
}
