'use client';

import { useEffect, useState } from 'react';

// LINE ミニアプリ（LIFF）の中で開いたとき：
//   ・サイトにまだログインしていなければ、LINE の ID トークンで自動ログインする
//   ・?to=/listings のような行き先があれば、そこへ進む（リッチメニュー・LINE のお知らせから）
// LINE の外（ふつうのブラウザ）で開いたときは何もしない。

type Liff = {
  init: (o: { liffId: string }) => Promise<void>;
  isInClient: () => boolean;
  isLoggedIn: () => boolean;
  login: (o?: { redirectUri?: string }) => void;
  getIDToken: () => string | null;
};

const SDK = 'https://static.line-scdn.net/liff/edge/2/sdk.js';

function loadSdk(): Promise<Liff> {
  const w = window as unknown as { liff?: Liff };
  if (w.liff) return Promise.resolve(w.liff);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SDK;
    s.async = true;
    s.onload = () => (w.liff ? resolve(w.liff) : reject(new Error('liff')));
    s.onerror = () => reject(new Error('liff'));
    document.head.appendChild(s);
  });
}

// 以前のミニアプリ（?view=satei など）のリンク・リッチメニューも、同じ行き先に読みかえる
const OLD_VIEW: Record<string, string> = { satei: '/listings/valuation', mypage: '/dashboard', docs: '/listings/valuation' };

function nextPath(): string | null {
  const q = new URLSearchParams(window.location.search);
  const to = q.get('to') ?? OLD_VIEW[q.get('view') ?? ''] ?? null;
  return to && to.startsWith('/') && !to.startsWith('//') ? to : null;
}

export function LiffBridge({ liffId, loggedIn }: { liffId: string; loggedIn: boolean }) {
  const [status, setStatus] = useState<'idle' | 'signing' | 'error'>('idle');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let liff: Liff;
      try {
        liff = await loadSdk();
        await liff.init({ liffId });
      } catch {
        return; // LINE の外・SDK が読めないときは、ふつうのページとして使う
      }
      if (cancelled) return;
      const to = nextPath();

      if (loggedIn) {
        if (to) window.location.replace(to);
        return;
      }
      if (!liff.isInClient() && !liff.isLoggedIn()) return; // ブラウザでは「LINEでログイン」ボタンを使ってもらう
      if (!liff.isLoggedIn()) { liff.login({ redirectUri: window.location.href }); return; }

      const idToken = liff.getIDToken();
      if (!idToken) return;
      setStatus('signing');
      try {
        const res = await fetch('/api/auth/liff', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken, to: to ?? '/line' }),
        });
        const d = (await res.json()) as { url?: string };
        if (d.url) window.location.replace(d.url);
        else setStatus('error');
      } catch {
        setStatus('error');
      }
    })();
    return () => { cancelled = true; };
  }, [liffId, loggedIn]);

  if (status === 'signing') {
    return <p className="rounded-xl bg-navy-50 px-4 py-3 text-sm font-bold text-navy-700">LINEの情報でログインしています…</p>;
  }
  if (status === 'error') {
    return (
      <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
        自動でログインできませんでした。下の「LINEでログイン」からお試しください。
      </p>
    );
  }
  return null;
}
