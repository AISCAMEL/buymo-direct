// 認証（Supabase Auth）のエラーを、利用者向けの日本語に置き換える。
// 英語や内部のエラー文はそのまま出さない。
// メールアドレスが登録済みかどうかが分かる出し分けはしない（再設定の申請は、結果にかかわらず同じ案内を出す）。

export type AuthErrorContext = 'login' | 'signup' | 'reset_request' | 'reset_update';

type AuthErrorLike = { code?: unknown; message?: unknown; status?: unknown; name?: unknown };

const MSG = {
  invalidCredentials: 'メールアドレスまたはパスワードが正しくありません。',
  emailNotConfirmed:
    'メールアドレスの確認が済んでいません。登録時にお送りした確認メールのリンクを開いてから、もう一度ログインしてください。',
  rateLimited: '短時間に操作が続いたため、一時的に受け付けを止めています。しばらく時間をおいてから、もう一度お試しください。',
  network: '通信できませんでした。電波のよい場所で、もう一度お試しください。',
  weakPassword: 'パスワードが簡単すぎます。6文字以上で、英字と数字を組み合わせるなど推測されにくいものにしてください。',
  samePassword: '今までと同じパスワードは使えません。別のパスワードを入力してください。',
  reauth: '安全のため、もう一度本人確認が必要です。「メールで設定する」から、届いたメールのリンクで設定してください。',
  linkExpired: '再設定用のリンクの有効期限が切れたか、すでに使われています。お手数ですが、もう一度再設定メールをお送りください。',
  banned: 'このアカウントではログインできません。お手数ですが、お問い合わせください。',
  signupFailed:
    'このメールアドレスでは登録を完了できませんでした。メールアドレスをご確認ください。すでに登録済みの場合は、ログインするか、パスワードの再設定をお試しください。',
  defaults: {
    login: 'ログインできませんでした。時間をおいて、もう一度お試しください。',
    signup: '登録できませんでした。時間をおいて、もう一度お試しください。',
    reset_request: '送信できませんでした。時間をおいて、もう一度お試しください。',
    reset_update: 'パスワードを変更できませんでした。時間をおいて、もう一度お試しください。',
  } satisfies Record<AuthErrorContext, string>,
};

/** 再設定メールの申請後に出す案内（登録の有無にかかわらず同じ文面）。 */
export const RESET_REQUEST_SENT =
  'ご入力のメールアドレスが登録されている場合は、パスワード再設定用のメールをお送りしました。メール内のリンクから新しいパスワードを設定してください。届かない場合は、迷惑メールフォルダをご確認のうえ、数分おいてからもう一度お試しください。';

function parts(err: unknown): { code: string; message: string; status: number | null; name: string } {
  const e = (err && typeof err === 'object' ? err : {}) as AuthErrorLike;
  return {
    code: typeof e.code === 'string' ? e.code : '',
    message: typeof e.message === 'string' ? e.message : typeof err === 'string' ? err : '',
    status: typeof e.status === 'number' ? e.status : null,
    name: typeof e.name === 'string' ? e.name : '',
  };
}

/** 通信そのものができなかった（サーバーの応答が無い）か。 */
export function isNetworkAuthError(err: unknown): boolean {
  const { message, name } = parts(err);
  return (
    name === 'AuthRetryableFetchError' ||
    /failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(message)
  );
}

/** 認証エラーを利用者向けの日本語にする。知らないエラーは場面ごとの一般的な文面にする（英語は出さない）。 */
export function authErrorMessage(err: unknown, context: AuthErrorContext): string {
  const { code, message, status, name } = parts(err);
  const m = message.toLowerCase();

  if (isNetworkAuthError(err)) return MSG.network;
  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || status === 429 || /rate limit|too many requests|for security purposes/.test(m)) {
    return MSG.rateLimited;
  }

  if (context === 'login') {
    if (code === 'invalid_credentials' || /invalid login credentials/.test(m)) return MSG.invalidCredentials;
    if (code === 'email_not_confirmed' || /email not confirmed/.test(m)) return MSG.emailNotConfirmed;
    if (code === 'user_banned' || /banned/.test(m)) return MSG.banned;
    // 入力形式の誤りなども、存在の有無が分からないよう同じ文面にまとめる
    if (code === 'validation_failed' || code === 'user_not_found' || status === 400) return MSG.invalidCredentials;
    return MSG.defaults.login;
  }

  if (context === 'signup') {
    if (code === 'weak_password' || /password should|weak password/.test(m)) return MSG.weakPassword;
    // 登録済み・形式の誤り・新規登録の停止は同じ文面（登録済みかどうかを出し分けない）
    if (
      code === 'user_already_exists' || code === 'email_exists' || code === 'email_address_invalid' ||
      code === 'validation_failed' || code === 'signup_disabled' || code === 'email_address_not_authorized' ||
      /already registered|already been registered|invalid email|unable to validate email|signups not allowed/.test(m)
    ) {
      return MSG.signupFailed;
    }
    return MSG.defaults.signup;
  }

  if (context === 'reset_update') {
    if (code === 'reauthentication_needed' || /reauthentication/.test(m)) return MSG.reauth;
    if (code === 'same_password' || /should be different from the old password/.test(m)) return MSG.samePassword;
    if (code === 'weak_password' || /password should|weak password/.test(m)) return MSG.weakPassword;
    if (
      code === 'session_not_found' || code === 'session_expired' || code === 'otp_expired' || code === 'bad_jwt' ||
      name === 'AuthSessionMissingError' || /auth session missing|session.*(expired|not found)|jwt expired/.test(m)
    ) {
      return MSG.linkExpired;
    }
    return MSG.defaults.reset_update;
  }

  // reset_request：通信エラー以外は、送信できたときと同じ案内にする（呼び出し側で RESET_REQUEST_SENT を使う）
  return MSG.defaults.reset_request;
}
