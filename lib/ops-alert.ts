// 運営（本部）への要対応メール。本番だけ送る（プレビュー・開発では送らず、ログにだけ残す）。
import { sendEmail, opsEmail, emailLayout } from '@/lib/email';
import { mailSiteUrl } from '@/lib/site-url';

export function escapeHtml(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

/** lines は利用者の入力を含んでよい（ここで無害化する）。path は管理画面のパス。 */
export async function alertOps(title: string, lines: string[], path?: string): Promise<void> {
  if (process.env.VERCEL_ENV !== 'production') {
    console.info(`[ops-alert] 本番以外のため送信しません: ${title}`);
    return;
  }
  const to = opsEmail();
  if (!to) {
    console.warn(`[ops-alert] 通知先が未設定のため送れません: ${title}`);
    return;
  }
  const site = mailSiteUrl();
  const body = lines.map((l) => `<p style="margin:8px 0;color:#475569;font-size:14px">${escapeHtml(l)}</p>`).join('');
  const link = path ? `<p style="margin:16px 0"><a href="${escapeHtml(site + path)}">管理画面で確認する</a></p>` : '';
  const res = await sendEmail({ to, subject: `【BUYMO】${title}`, html: emailLayout(escapeHtml(title), body + link) });
  if (!res.ok) console.error(`[ops-alert] 送信に失敗: ${title}: ${res.error ?? '未設定'}`);
}
