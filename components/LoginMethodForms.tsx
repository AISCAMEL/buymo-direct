'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { authErrorMessage } from '@/lib/auth-errors';
import { saveLoginEmail, sendLoginEmailCode } from '@/app/dashboard/login/actions';

const NG = 'rounded-lg bg-red-50 p-2 text-sm text-red-600';
const OK = 'rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800';
const NET = '通信できませんでした。電波のよい場所で、もう一度お試しください。';

function passwordProblem(p: string, c: string): string | null {
  if (p.length < 6) return 'パスワードは6文字以上で入力してください。';
  return p === c ? null : '確認用のパスワードが一致しません。同じパスワードを2回入力してください。';
}

function PasswordFields({ p, c, setP, setC }: { p: string; c: string; setP: (v: string) => void; setC: (v: string) => void }) {
  return (
    <>
      <div>
        <label htmlFor="lm-password" className="label">新しいパスワード（6文字以上）</label>
        <input id="lm-password" type="password" required minLength={6} className="input" value={p} onChange={(e) => setP(e.target.value)} autoComplete="new-password" />
      </div>
      <div>
        <label htmlFor="lm-confirm" className="label">新しいパスワード（確認のためもう一度）</label>
        <input id="lm-confirm" type="password" required minLength={6} className="input" value={c} onChange={(e) => setC(e.target.value)} autoComplete="new-password" />
      </div>
    </>
  );
}

/** LINEで登録した方：メールを確認コードで確かめて、パスワードと一緒に登録する。 */
export function LoginEmailForm() {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [p, setP] = useState('');
  const [c, setC] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function run(fn: () => Promise<{ ok: boolean; error?: string }>, then: () => void) {
    setError(null);
    setLoading(true);
    try {
      const r = await fn();
      if (r.ok) then();
      else setError(r.error ?? null);
    } catch {
      setError(NET);
    } finally {
      setLoading(false);
    }
  }

  if (!sentTo) {
    return (
      <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); const to = email.trim(); void run(() => sendLoginEmailCode(to), () => setSentTo(to)); }}>
        <div>
          <label htmlFor="lm-email" className="label">ログインに使うメールアドレス</label>
          <input id="lm-email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </div>
        {error && <p role="alert" className={NG}>{error}</p>}
        <button type="submit" disabled={loading} className="btn-primary w-full py-3">{loading ? '送信中…' : '確認コードを送る'}</button>
      </form>
    );
  }
  return (
    <form
      className="mt-4 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const ng = passwordProblem(p, c);
        if (ng) { setError(ng); return; }
        void run(() => saveLoginEmail(sentTo, code, p), () => window.location.assign('/dashboard/login?saved=1'));
      }}
    >
      <p role="status" className={OK}><span className="break-all font-bold">{sentTo}</span> に確認コードを送りました。届かない場合は、迷惑メールフォルダもご確認ください。</p>
      <div>
        <label htmlFor="lm-code" className="label">確認コード（8文字）</label>
        <input id="lm-code" required className="input tracking-widest" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" autoCapitalize="characters" />
      </div>
      <PasswordFields p={p} c={c} setP={setP} setC={setC} />
      {error && <p role="alert" className={NG}>{error}</p>}
      <button type="submit" disabled={loading} className="btn-primary w-full py-3">{loading ? '登録しています…' : '登録する'}</button>
      <button type="button" disabled={loading} onClick={() => { setSentTo(''); setCode(''); setError(null); }} className="w-full text-sm font-bold text-navy-500 underline">
        メールアドレスを直す・コードを送り直す
      </button>
    </form>
  );
}

/** メールアドレスがある方：パスワードの設定・変更。 */
export function PasswordForm() {
  const [p, setP] = useState('');
  const [c, setC] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const ng = passwordProblem(p, c);
    setError(ng);
    if (ng) return;
    setLoading(true);
    try {
      const { error: err } = await createClient().auth.updateUser({ password: p });
      if (err) throw err;
      setDone(true);
    } catch (err) {
      setError(authErrorMessage(err, 'reset_update'));
    } finally {
      setLoading(false);
    }
  }

  if (done) return <p role="status" className={`mt-4 ${OK}`}>パスワードを設定しました。次回から、このメールアドレスとパスワードでもログインできます。</p>;
  return (
    <form onSubmit={submit} className="mt-4 space-y-4">
      <PasswordFields p={p} c={c} setP={setP} setC={setC} />
      {error && <p role="alert" className={NG}>{error}</p>}
      <button type="submit" disabled={loading} className="btn-primary w-full py-3">{loading ? '設定しています…' : 'パスワードを設定する'}</button>
      <p className="text-xs text-slate-500">
        うまくいかないときは、<Link href="/login/forgot?redirect=/dashboard/login" className="font-bold underline">メールで設定する</Link>こともできます。
      </p>
    </form>
  );
}
