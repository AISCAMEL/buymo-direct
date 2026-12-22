'use server';

import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { emailLayout, sendEmail } from '@/lib/email';
import { normEmail } from '@/lib/leads/types';
import { lineUserIdFromEmail } from '@/lib/line';
import { authErrorMessage } from '@/lib/auth-errors';
import { checkLoginEmailCode, codeLogKey, makeLoginEmailCode, saveLineLink, takeSendSlot } from '@/lib/login-email';

export type LoginEmailResult = { ok: true } | { ok: false; error: string };
const fail = (error: string): LoginEmailResult => ({ ok: false, error });
const BUSY = '処理できませんでした。時間をおいて、もう一度お試しください。';

/** LINEの仮のメールのままの会員だけが対象。 */
async function lineMember() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const lineUserId = lineUserIdFromEmail(user?.email);
  return user?.email && lineUserId ? { supabase, user, currentEmail: user.email, lineUserId } : null;
}

export async function sendLoginEmailCode(rawEmail: string): Promise<LoginEmailResult> {
  const m = await lineMember();
  if (!m) return fail('ログインし直してから、もう一度お試しください。');
  const newEmail = normEmail(String(rawEmail ?? ''));
  if (!newEmail) return fail('メールアドレスの形式をご確認ください。');
  const { emailDomainError } = await import('@/lib/contact-validation.server');
  const emailError = await emailDomainError(newEmail);
  if (emailError) return fail(emailError);
  try {
    if (!(await takeSendSlot(createServiceClient(), codeLogKey(m.user.id)))) {
      return fail('続けて送ることはできません。1分以上おいてからお試しください（1日10回まで）。');
    }
    const code = makeLoginEmailCode({ userId: m.user.id, currentEmail: m.currentEmail, newEmail }, process.env.SUPABASE_SERVICE_ROLE_KEY!);
    const r = await sendEmail({
      to: newEmail,
      subject: '【BUYMO】ログイン用メールアドレスの確認コード',
      html: emailLayout('確認コード', `
        <p>BUYMOの画面に、次の確認コードを入力してください。</p>
        <p style="font-size:26px;font-weight:700;letter-spacing:4px">${code}</p>
        <p style="font-size:13px;color:#64748b">20分ほどで使えなくなります。心当たりがない場合は、このメールを無視してください。コードは誰にも教えないでください。</p>`),
    });
    if (!r.ok) {
      console.error('[login-email] send ' + (r.error ?? 'skipped'));
      return fail('確認コードのメールを送れませんでした。時間をおいて、もう一度お試しください。');
    }
    return { ok: true };
  } catch (e) {
    console.error('[login-email] ' + (e instanceof Error ? e.message : 'failed'));
    return fail(BUSY);
  }
}

export async function saveLoginEmail(rawEmail: string, code: string, password: string): Promise<LoginEmailResult> {
  const m = await lineMember();
  if (!m) return fail('ログインし直してから、もう一度お試しください。');
  const newEmail = normEmail(String(rawEmail ?? ''));
  if (!newEmail) return fail('メールアドレスの形式をご確認ください。');
  if (typeof password !== 'string' || password.length < 6) return fail('パスワードは6文字以上で入力してください。');
  const input = { userId: m.user.id, currentEmail: m.currentEmail, newEmail };
  if (!checkLoginEmailCode(input, String(code ?? ''), process.env.SUPABASE_SERVICE_ROLE_KEY ?? '')) {
    return fail('確認コードが違うか、期限が切れています。もう一度ご確認いただくか、コードを送り直してください。');
  }
  try {
    const svc = createServiceClient();
    await saveLineLink(svc, m.lineUserId, m.user.id); // 先に控える（LINEログインで同じ会員に入れるように）
    const { error } = await svc.auth.admin.updateUserById(m.user.id, {
      email: newEmail,
      email_confirm: true,
      password,
      user_metadata: { ...m.user.user_metadata, line_user_id: m.lineUserId }, // LINEへのお知らせの送り先
    });
    if (error) {
      console.warn('[login-email] update ' + JSON.stringify({ code: error.code, status: error.status }));
      if (error.code === 'weak_password') return fail(authErrorMessage(error, 'reset_update'));
      // 使用中のメールでも、認証側は「email_exists」ではなく 500 を返すことがある
      return fail('このメールアドレスでは登録できませんでした。すでに別のBUYMOアカウントで使われている場合は、別のメールアドレスをお使いください。');
    }
    // パスワードを変えると今のログインが切れるので、新しいパスワードで入り直す
    const { error: signInError } = await m.supabase.auth.signInWithPassword({ email: newEmail, password });
    if (signInError) console.warn('[login-email] signin ' + JSON.stringify({ code: signInError.code, status: signInError.status }));
    return { ok: true };
  } catch (e) {
    console.error('[login-email] ' + (e instanceof Error ? e.message : 'failed'));
    return fail(BUSY);
  }
}
