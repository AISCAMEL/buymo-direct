'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { SocialLoginButtons } from '@/components/SocialLoginButtons';
import { checkEmail, EMAIL_ERROR } from '@/lib/appraisal-input';
import { authErrorMessage } from '@/lib/auth-errors';
import { safeRedirectPath } from '@/lib/safe-redirect';

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const params = useSearchParams();
  // ログイン後は会員のマイページへ（redirect 指定があればそれを優先）。
  const redirectTo = safeRedirectPath(params.get('redirect'), mode === 'login' ? '/dashboard' : '/');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // OAuthコールバックからのエラーを日本語で表示
  useEffect(() => {
    const e = params.get('error');
    if (!e) return;
    const MAP: Record<string, string> = {
      line_not_configured: 'LINEログインは現在準備中です（設定が未完了）。メールでのログインをご利用ください。',
      line_config: 'LINEログインは現在準備中です（設定が未完了）。',
      line_state: 'LINEログインの認証に失敗しました。もう一度お試しください。',
      line_token: 'LINE認証に失敗しました。時間をおいて再度お試しください。',
      line_profile: 'LINEのプロフィール取得に失敗しました。',
      line_auth: 'ログイン処理に失敗しました。もう一度お試しください。',
      line_denied: 'LINEでのログインがキャンセルされました。もう一度お試しいただくか、メールでログインしてください。',
      line_error: 'LINE側でログインを完了できませんでした。時間をおいて再度お試しいただくか、メールでログインしてください。',
      auth: 'ログインの仕上げに失敗しました。お手数ですが、もう一度ログインしてください。',
    };
    setError(MAP[e] ?? 'ログインに失敗しました。もう一度お試しください。');
  }, [params]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    const supabase = createClient();

    try {
      if (mode === 'signup') {
        if (!checkEmail(email)) { setError(EMAIL_ERROR); return; }
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: displayName || email.split('@')[0] },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) throw error;
        if (data.session) {
          router.push(redirectTo);
          router.refresh();
        } else {
          setInfo('確認メールを送信しました。メール内のリンクから登録を完了してください。');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push(redirectTo);
        router.refresh();
      }
    } catch (err) {
      // 英語・内部のエラー文は出さず、日本語の案内にする（登録済みかどうかは出し分けない）
      setError(authErrorMessage(err, mode));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="card p-8">
        <h1 className="text-center text-2xl font-black">
          {mode === 'signup' ? '無料会員登録' : 'ログイン'}
        </h1>
        <p className="mt-1 text-center text-sm text-slate-500">
          {mode === 'signup' ? '出品・購入・メッセージにはアカウントが必要です' : 'おかえりなさい'}
        </p>

        {/* ── ソーシャルログイン ── */}
        <div className="mt-6">
          <SocialLoginButtons redirectPath={redirectTo} mode={mode} />
        </div>

        {mode === 'login' && (
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            LINEの画面で先に進めないときは、登録済みのメールアドレスとパスワードでもログインできます。
          </p>
        )}

        {/* ── 区切り ── */}
        <div className="my-5 flex items-center gap-3">
          <hr className="flex-1 border-slate-200" />
          <span className="text-xs font-bold text-slate-400">またはメールアドレスで</span>
          <hr className="flex-1 border-slate-200" />
        </div>

        {/* ── メールフォーム ── */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-display-name" className="label">表示名（ニックネーム）</label>
              <input
                id="auth-display-name"
                className="input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="例：カーマニア太郎"
              />
            </div>
          )}
          <div>
            <label htmlFor="auth-email" className="label">メールアドレス</label>
            <input
              id="auth-email"
              type="email"
              required
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="auth-password" className="label">パスワード</label>
              {mode === 'login' && (
                <Link href={`/login/forgot?redirect=${encodeURIComponent(redirectTo)}`} className="text-xs font-bold text-navy-500 underline hover:text-navy-700">
                  パスワードをお忘れ・未設定の方
                </Link>
              )}
            </div>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            />
          </div>

          {error && <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-600">{error}</p>}
          {info && <p role="status" className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-700">{info}</p>}

          <button type="submit" disabled={loading} className="btn-primary w-full py-3">
            {loading ? '処理中…' : mode === 'signup' ? '登録する' : 'ログイン'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          {mode === 'signup' ? (
            <>すでにアカウントをお持ちですか？{' '}
              <Link href="/login" className="font-bold text-navy-400 hover:underline">ログイン</Link>
            </>
          ) : (
            <>アカウントをお持ちでない方は{' '}
              <Link href="/signup" className="font-bold text-navy-400 hover:underline">新規登録</Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
