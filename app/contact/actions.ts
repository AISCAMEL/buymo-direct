'use server';

import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { intakeAccepted, intakeLead, liveDeps, type MailState } from '@/lib/leads/pipeline';
import { INTAKE_FAILED } from '@/lib/leads/types';
import { checkEmail, EMAIL_ERROR } from '@/lib/appraisal-input';
import { emailDomainError } from '@/lib/contact-validation.server';
import { createAttemptLimiter } from '@/lib/attempt-limit';

const CATEGORY_LABELS: Record<string, string> = {
  general: '一般的なお問い合わせ',
  buyback: '買取・無料査定について',
  listing: 'ダイレクト販売・出品について',
  payment: '決済・エスクローについて',
  account: 'アカウント・ログインについて',
  dealer: '加盟店申請について',
  repair: '故障・修理について',
  other: 'その他',
};

export type ContactResult = { ok: boolean; error?: string; caseId?: string | null; mail?: MailState; member?: boolean };
const byIp = createAttemptLimiter({ max: 15, windowMs: 15 * 60_000 });

export async function submitContact(input: {
  name: string;
  email: string;
  category: string;
  message: string;
}): Promise<ContactResult> {
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  if (byIp.blocked(ip)) return { ok: false, error: '送信の回数が多いため、しばらくおいてからお試しください。' };
  byIp.fail(ip);
  const name = (input.name ?? '').trim();
  const email = (input.email ?? '').trim();
  const category = CATEGORY_LABELS[input.category] ? input.category : 'general';
  const message = (input.message ?? '').trim();

  // 入力検証
  if (!name || name.length > 100) return { ok: false, error: 'お名前をご確認ください。' };
  if (!checkEmail(email) || email.length > 200)
    return { ok: false, error: EMAIL_ERROR };
  const emailError = await emailDomainError(email);
  if (emailError) return { ok: false, error: emailError };
  if (!message || message.length > 5000)
    return { ok: false, error: 'お問い合わせ内容をご確認ください。' };

  // ログインユーザーなら user_id を紐付け（任意）
  let userId: string | null = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id ?? null;
  } catch {
    /* 未ログインでも可 */
  }

  // DB保存（service role・ベストエフォート）
  let contactId: string | null = null;
  try {
    const service = createServiceClient();
    const ins = await service.from('contact_messages').insert({
      name,
      email,
      category,
      message,
      user_id: userId,
    }).select('id').maybeSingle();
    if (ins.error) throw new Error(ins.error.message);
    contactId = (ins.data as { id: string } | null)?.id ?? null;
  } catch (err) {
    // テーブル未作成やキー未設定でもフォーム自体は失敗させない（メール送信で補完）
    console.error('[contact] DB保存に失敗:', err instanceof Error ? err.message : err);
  }

  // 一元管理（lib/leads）：重複判定 → 自動返信（申込ごと）→ 社内通知。買取の相談は案件ボードにも登録し、買取の申込とまとめて追う
  const buyback = category === 'buyback';
  let caseId: string | null = null;
  let mail: MailState = 'delayed';
  let accepted = false;
  try {
    const r = await intakeLead({
      kind: buyback ? 'kaitori' : 'contact',
      replyKind: 'contact',
      entry: `お問い合わせフォーム（${CATEGORY_LABELS[category]}）`,
      name, email, userId,
      summary: `${CATEGORY_LABELS[category]}：${message.replace(/\s+/g, ' ').slice(0, 60)}`,
      lines: [`種別：${CATEGORY_LABELS[category]}`, `内容：${message.slice(0, 2000)}`],
      customerLines: [`お名前：${name} 様`, `種別：${CATEGORY_LABELS[category]}`, `お問い合わせ内容：${message.slice(0, 1000)}`],
      ref: { table: 'contact_messages', id: contactId },
      register: buyback,
      source: 'お問い合わせフォーム',
    }, await liveDeps());
    caseId = r.caseId;
    mail = r.mail;
    accepted = intakeAccepted(r);
  } catch (err) {
    console.error('[contact] 受付後の動線に失敗:', err instanceof Error ? err.message : err);
  }

  // 保存も社内への通知もできなかったときは、受け付けたと見せない
  if (!contactId && !accepted) return { ok: false, error: INTAKE_FAILED };
  return { ok: true, caseId, mail, member: !!userId };
}
