'use client';
import { useEffect, useRef, useState } from 'react';
import type { StatusCase } from '@/lib/case-status';
import { STATUS_LOOKUP_KEY } from '@/lib/receipt';
import { StatusCard } from '@/components/StatusTimeline';
import { scrollBehavior } from '@/lib/status-lookup-notice';

const KEY = STATUS_LOOKUP_KEY;

type Notice = { kind: 'ok' | 'none' | 'error'; text: string };

/** メールで6桁コードを確認した後に申込状況を表示する。 */
export function StatusLookup({ initialEmail = '', initialNo = '' }: { initialEmail?: string; initialNo?: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState('');
  const [proof, setProof] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [cases, setCases] = useState<StatusCase[] | null>(null);
  // 押したあとの照会が終わるたびに増える（同じ結果でも、もう一度スクロールする）
  const [scrollTick, setScrollTick] = useState(0);
  const resultRef = useRef<HTMLElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);

  const post = async (body: Record<string, string>) => {
    const response = await fetch('/api/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return await response.json() as { ok: boolean; message?: string; challenge?: string; proof?: string; cases?: StatusCase[]; error?: string };
  };

  const lookup = async (token: string, remember: boolean) => {
    setBusy(true);
    try {
      const response = await post({ action: 'lookup', proof: token });
      if (!response.ok) {
        setProof('');
        setCases(null);
        try { sessionStorage.removeItem(KEY); } catch { /* 保存できなくても表示は続ける */ }
        setNotice({ kind: 'error', text: response.error ?? '申込状況を確認できませんでした。' });
      } else {
        const found = response.cases ?? [];
        setCases(found);
        setNotice(found.length
          ? { kind: 'ok', text: `確認できました（${found.length}件）。下の「照会結果」に表示しています。` }
          : { kind: 'none', text: 'お申し込みは見つかりませんでした。' });
      }
    } catch {
      setNotice({ kind: 'error', text: '通信に失敗しました。時間をおいてもう一度お試しください。' });
    } finally {
      setBusy(false);
      if (remember) setScrollTick((n) => n + 1);
    }
  };

  const requestCode = async (remember: boolean) => {
    setBusy(true);
    setNotice(null);
    try {
      const response = await post({ action: 'request-code', email });
      if (!response.ok) {
        setNotice({ kind: 'error', text: response.error ?? '確認コードを送信できませんでした。' });
      } else {
        setChallenge(response.challenge ?? '');
        setProof('');
        setCases(null);
        setNotice({ kind: 'ok', text: response.message ?? '該当するお申し込みがある場合、確認コードをメールでお送りします。' });
      }
    } catch {
      setNotice({ kind: 'error', text: '通信に失敗しました。時間をおいてもう一度お試しください。' });
    } finally {
      setBusy(false);
      if (remember) setScrollTick((n) => n + 1);
    }
  };

  const verifyCode = async (remember: boolean) => {
    setBusy(true);
    setNotice(null);
    try {
      const response = await post({ action: 'verify-code', challenge, code });
      if (!response.ok || !response.proof) {
        setNotice({ kind: 'error', text: response.error ?? '確認コードを確認できませんでした。' });
      } else {
        setProof(response.proof);
        setCode('');
        try { sessionStorage.setItem(KEY, response.proof); } catch { /* 保存できなくても表示は続ける */ }
        await lookup(response.proof, false);
      }
    } catch {
      setNotice({ kind: 'error', text: '通信に失敗しました。時間をおいてもう一度お試しください。' });
    } finally {
      setBusy(false);
      if (remember) setScrollTick((n) => n + 1);
    }
  };

  useEffect(() => {
    if (!scrollTick) return;
    const target = cases?.length ? resultRef.current : noticeRef.current;
    target?.scrollIntoView({ behavior: scrollBehavior(), block: cases?.length ? 'start' : 'center' });
  }, [scrollTick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(KEY);
      if (saved) {
        setProof(saved);
        void lookup(saved, false);
      }
    } catch { /* なし */ }
  }, []);

  return (
    <div className="space-y-4">
      <form className="card space-y-3 p-5" onSubmit={(ev) => {
        ev.preventDefault();
        if (proof) void lookup(proof, true);
        else if (challenge) void verifyCode(true);
        else void requestCode(true);
      }}>
        <h2 className="font-bold text-navy-800">お申し込みの確認</h2>
        <p className="text-sm text-slate-600">申込時に登録したメールアドレスへ確認コードを送ります。コードを確認後、お申し込み状況を表示します。</p>
        {initialNo && <p className="rounded-lg bg-navy-50 px-3 py-2 text-sm font-bold text-navy-800">受付番号：{initialNo}</p>}
        {!proof && (
          <label className="block text-sm font-bold">メールアドレス
            <input className="input mt-1 w-full" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        )}
        {challenge && !proof && (
          <label className="block text-sm font-bold">メールで受け取った6桁の確認コード
            <input className="input mt-1 w-full" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9０-９]{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
        )}
        <div className="flex flex-wrap gap-3">
          {!proof && <button type="submit" className="btn-primary" disabled={busy}>{busy ? '確認しています…' : challenge ? 'コードを確認する' : '確認コードを送信'}</button>}
          {proof && <button type="submit" className="btn-primary" disabled={busy}>{busy ? '確認しています…' : '申込状況を更新'}</button>}
          {challenge && !proof && <button type="button" className="text-sm font-bold text-accent-600 underline" disabled={busy} onClick={() => void requestCode(true)}>確認コードを再送</button>}
          {proof && <button type="button" className="text-sm font-bold text-accent-600 underline" onClick={() => {
            setProof('');
            setChallenge('');
            setCases(null);
            setNotice(null);
            try { sessionStorage.removeItem(KEY); } catch { /* 保存できなくても表示は続ける */ }
          }}>別のメールアドレスで確認</button>}
        </div>
        <div ref={noticeRef} role="status" aria-live="polite" className="scroll-mt-24" data-part="lookup-notice">
          {notice && (
            <p data-kind={notice.kind} className={`rounded-lg px-3 py-2 text-sm font-bold ${notice.kind === 'ok' ? 'bg-emerald-50 text-emerald-800' : notice.kind === 'none' ? 'bg-amber-50 text-amber-800' : 'bg-red-50 text-red-700'}`}>{notice.text}</p>
          )}
        </div>
      </form>
      {cases && cases.length > 0 && (
        <section ref={resultRef} className="scroll-mt-24 space-y-3" aria-labelledby="status-lookup-result" data-part="lookup-result">
          <div>
            <h2 id="status-lookup-result" className="font-bold text-navy-800">照会結果</h2>
            {/* スクロールした先でも完了が分かるように（読み上げはボタン近くの一言で行う） */}
            <p className="mt-1 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800" aria-hidden="true">✓ 確認できました（{cases.length}件）</p>
            <p className="mt-1 text-xs text-slate-500">入力した内容と一致したお申し込みです。</p>
          </div>
          {cases.map((c) => <StatusCard key={`${c.kind}-${c.id}`} c={c} />)}
        </section>
      )}
    </div>
  );
}
