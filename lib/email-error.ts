// メール送信の失敗理由を、運営が読める日本語にする。
// Resend の生メッセージ（英語・JSON）は通知メール・管理画面・Slack には出さず、サーバーのログにだけ残す。

export const MAIL_ERROR = {
  badTo: '宛先のメールアドレスのドメインが架空または無効のため、送信できませんでした',
  sender: 'メール送信の設定（送信元ドメイン・APIキー）に問題があり、送信できませんでした',
  busy: 'メール送信が混み合っているか、送信数の上限に達したため、送信できませんでした',
  down: 'メール送信サービスの一時的な障害のため、送信できませんでした',
  network: 'メール送信サービスに接続できず、送信できませんでした',
  other: 'メール送信サービスに受け付けられず、送信できませんでした',
} as const;

/** Resend の応答（ステータスと本文）から日本語の理由を決める */
export function resendErrorJa(status: number, body = ''): string {
  if (status === 429) return MAIL_ERROR.busy;
  if (status >= 500) return MAIL_ERROR.down;
  if (/invalid [\\`'"]*from|`from`/i.test(body)) return MAIL_ERROR.sender;
  if (status === 401 || status === 403) return MAIL_ERROR.sender;
  if (status === 422 && /invalid [\\`'"]*to\b|`to`|testing email address|example\.com|recipient/i.test(body)) return MAIL_ERROR.badTo;
  return MAIL_ERROR.other;
}

/** 以前に記録された英語の生エラー（「Resend 422: {…}」など）も、画面に出すときに日本語へ直す。関係ない文はそのまま返す */
export function mailErrorJa(error: string): string {
  const m = error.match(/^Resend (\d{3})(?::\s*([\s\S]*))?$/);
  return m ? resendErrorJa(Number(m[1]), m[2]) : error;
}
