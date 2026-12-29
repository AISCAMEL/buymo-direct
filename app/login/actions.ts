'use server';

import { after } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { emailLayout, isEmailConfigured, sendEmail } from '@/lib/email';
import { normEmail } from '@/lib/leads/types';
import { resetLogKey, takeSendSlot } from '@/lib/login-email';
import { safeRedirectPath } from '@/lib/safe-redirect';
import { mailSiteUrl } from '@/lib/site-url';

/**
 * パスワードの設定・再設定メールを送る。BUYMOのメール送信を使い、どの端末・ブラウザで開いても使えるリンクにする。
 * 登録の有無が分からないよう、送信は応答のあとに行い、結果は返さない。
 * 'fallback'：BUYMOのメール送信が未設定なので、画面側で Supabase 標準のメールを使う。
 */
export async function requestPasswordReset(rawEmail: string, rawRedirect: string): Promise<'accepted' | 'fallback'> {
  if (!isEmailConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return 'fallback';
  const email = normEmail(typeof rawEmail === 'string' ? rawEmail : null); // LINEの仮のメールは null
  const next = safeRedirectPath(typeof rawRedirect === 'string' ? rawRedirect : null, '/dashboard');
  if (email) {
    after(async () => {
      try {
        await sendReset(email, next);
      } catch (e) {
        console.error('[password-reset] ' + (e instanceof Error ? e.message : 'failed'));
      }
    });
  }
  return 'accepted';
}

async function sendReset(email: string, next: string): Promise<void> {
  const svc = createServiceClient();
  // リンクを作り直すと前のメールのリンクが使えなくなるので、作る前に間隔を確かめる
  if (!(await takeSendSlot(svc, resetLogKey(email)))) return;
  const { data, error } = await svc.auth.admin.generateLink({ type: 'recovery', email });
  const token = data?.properties?.hashed_token;
  if (error || !token) {
    if (error?.code !== 'user_not_found' && error?.status !== 404) console.warn('[password-reset] link ' + JSON.stringify({ code: error?.code, status: error?.status }));
    return;
  }
  const site = mailSiteUrl();
  // 合言葉は # の後ろに置く（サーバーの記録やアクセス解析に残らない）。使うのはパスワードを送信したときだけ。
  const url = `${site}/login/reset?redirect=${encodeURIComponent(next)}#token_hash=${encodeURIComponent(token)}`;
  const r = await sendEmail({
    to: email,
    subject: '【BUYMO】パスワードの設定',
    html: emailLayout('パスワードの設定', `
      <p>下のボタンから、新しいパスワードを設定してください。</p>
      <p><a href="${url}" style="display:inline-block;padding:12px 24px;background:#0F766E;border-radius:8px;color:#fff;text-decoration:none;font-weight:700">パスワードを設定する</a></p>
      <p style="font-size:13px;color:#64748b">リンクは1回だけ使えます。時間がたつと使えなくなります。心当たりがない場合は、このメールを無視してください。パスワードは変わりません。</p>`),
  });
  if (!r.ok) console.error('[password-reset] send ' + (r.error ?? 'skipped'));
}
