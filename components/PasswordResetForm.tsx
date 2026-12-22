'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { authErrorMessage, isNetworkAuthError, RESET_REQUEST_SENT } from '@/lib/auth-errors';
import { safeRedirectPath } from '@/lib/safe-redirect';
import { requestPasswordReset } from '@/app/login/actions';

/** 設定・再設定メールの申請（BUYMOのメール送信。未設定の環境では Supabase 標準の resetPasswordForEmail）。登録の有無にかかわらず同じ案内を出す。 */
export function ForgotPasswordForm() {
  const params = useSearchParams();
  const next = safeRedirectPath(params.get('redirect'), '/dashboard');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  // 再設定リンクの期限切れ・使用済みで戻ってきたとき
  const expired = params.get('error') === 'expired';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if ((await requestPasswordReset(email.trim(), next)) === 'accepted') {
        setSent(true);
        return;
      }
      const supabase = createClient();
      const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?redirect=${encodeURIComponent('/login/reset')}`,
      });
      // 通信できなかったときだけ知らせる。それ以外（未登録・回数制限など）は送信できたときと同じ案内にする
      if (err && isNetworkAuthError(err)) {
        setError(authErrorMessage(err, 'reset_request'));
        return;
      }
      if (err) console.warn('[password-reset] request', err.status);
      setSent(true);
    } catch (err) {
      setError(authErrorMessage(err, 'reset_request'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="card p-8">
        <h1 className="text-center text-2xl font-black">パスワードの設定・再設定</h1>
        <p className="mt-2 text-center text-sm text-slate-500">
          ご登録のメールアドレスを入力してください。新しいパスワードを設定するためのリンクをお送りします。
        </p>

        {expired && !sent && (
          <p role="alert" className="mt-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            再設定用のリンクの有効期限が切れたか、すでに使われています。お手数ですが、もう一度メールをお送りください。
          </p>
        )}

        {sent ? (
          <div className="mt-6 space-y-4">
            <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm leading-relaxed text-emerald-800">{RESET_REQUEST_SENT}</p>
            <Link href="/login" className="btn-outline w-full justify-center">ログイン画面に戻る</Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="reset-email" className="label">メールアドレス</label>
              <input
                id="reset-email"
                type="email"
                required
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="例：taro@example.com"
              />
            </div>
            {error && <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-600">{error}</p>}
            <button type="submit" disabled={loading} className="btn-primary w-full py-3">
              {loading ? '送信中…' : '再設定用のメールを送る'}
            </button>
          </form>
        )}

        <p className="mt-6 text-xs leading-relaxed text-slate-500">
          Googleで登録した方も、同じメールアドレスでパスワードを設定できます。LINEで登録した方は、LINEでログインしたあと、マイページの
          <Link href="/dashboard/login" className="font-bold text-navy-400 hover:underline">ログイン方法</Link>
          でメールアドレスとパスワードを登録できます。
        </p>
      </div>
    </div>
  );
}

/**
 * 再設定リンクから来た方の、新しいパスワードの設定。
 * リンクの合言葉（# の後ろ）は、パスワードを送信したときに初めて使う（メールの安全確認ソフトが先に開いても無効にならない）。
 */
export function ResetPasswordForm() {
  const next = safeRedirectPath(useSearchParams().get('redirect'), '/dashboard');
  const tokenHash = useRef<string | null>(null);
  const [ready, setReady] = useState<'checking' | 'ok' | 'none'>('checking');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token_hash');
    if (token) {
      tokenHash.current = token;
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    if (tokenHash.current) { setReady('ok'); return; }
    // Supabase 標準のメール（/auth/callback 経由）で来たときは、ログイン状態になっているかを確かめる
    let alive = true;
    createClient()
      .auth.getUser()
      .then(({ data }) => { if (alive) setReady(data.user ? 'ok' : 'none'); })
      .catch(() => { if (alive) setReady('none'); });
    return () => { alive = false; };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 6) { setError('パスワードは6文字以上で入力してください。'); return; }
    if (password !== confirm) { setError('確認用のパスワードが一致しません。同じパスワードを2回入力してください。'); return; }
    setLoading(true);
    try {
      const supabase = createClient();
      if (tokenHash.current) {
        const { error: otpError } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash.current });
        if (otpError) {
          if (isNetworkAuthError(otpError)) throw otpError;
          tokenHash.current = null;
          setReady('none');
          return;
        }
        tokenHash.current = null; // 合言葉は1回だけ。パスワードの入れ直しは、このログイン状態で続けられる
      }
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) throw err;
      setDone(true);
    } catch (err) {
      setError(authErrorMessage(err, 'reset_update'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="card p-8">
        <h1 className="text-center text-2xl font-black">新しいパスワードの設定</h1>

        {ready === 'checking' && <p className="mt-6 text-center text-sm text-slate-500">確認しています…</p>}

        {ready === 'none' && (
          <div className="mt-6 space-y-4">
            <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              再設定用のリンクの有効期限が切れたか、すでに使われています。お手数ですが、もう一度再設定メールをお送りください。
            </p>
            <Link href="/login/forgot" className="btn-primary w-full justify-center">再設定メールを送り直す</Link>
          </div>
        )}

        {ready === 'ok' && done && (
          <div className="mt-6 space-y-4">
            <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
              パスワードを設定しました。次回からは、メールアドレスとこのパスワードでログインできます。
            </p>
            <Link href={next} className="btn-primary w-full justify-center">{next.startsWith('/admin') ? '管理画面へ' : next === '/dashboard' ? 'マイページへ' : '続ける'}</Link>
          </div>
        )}

        {ready === 'ok' && !done && (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="new-password" className="label">新しいパスワード（6文字以上）</label>
              <input
                id="new-password"
                type="password"
                required
                minLength={6}
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div>
              <label htmlFor="new-password-confirm" className="label">新しいパスワード（確認のためもう一度）</label>
              <input
                id="new-password-confirm"
                type="password"
                required
                minLength={6}
                className="input"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            {error && <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-600">{error}</p>}
            <button type="submit" disabled={loading} className="btn-primary w-full py-3">
              {loading ? '設定しています…' : 'パスワードを設定する'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
