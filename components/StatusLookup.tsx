'use client';
import { useEffect, useRef, useState } from 'react';
import type { StatusCase } from '@/lib/case-status';
import { STATUS_LOOKUP_KEY } from '@/lib/receipt';
import { StatusCard } from '@/components/StatusTimeline';
import { lookupNotice, scrollBehavior, type LookupNotice } from '@/lib/status-lookup-notice';

const KEY = STATUS_LOOKUP_KEY;

/** メール＋電話番号の下4桁（旧会員ページと同じ照合）、または受付番号＋電話番号（全桁）で申込状況を見る */
export function StatusLookup({ initialEmail = '', initialNo = '' }: { initialEmail?: string; initialNo?: string }) {
  const [by, setBy] = useState<'email' | 'no'>(initialNo ? 'no' : 'email');
  const [no, setNo] = useState(initialNo);
  const [email, setEmail] = useState(initialEmail);
  const [tel, setTel] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<LookupNotice | null>(null);
  const [cases, setCases] = useState<StatusCase[] | null>(null);
  // 押したあとの照会が終わるたびに増える（同じ結果でも、もう一度スクロールする）
  const [scrollTick, setScrollTick] = useState(0);
  const resultRef = useRef<HTMLElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);

  const run = async (e: string, t: string, remember: boolean, byNo = false) => {
    setBusy(true); setNotice(null);
    let res: { ok: boolean; cases?: StatusCase[]; error?: string } | null = null;
    try {
      const r = await fetch('/api/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(byNo ? { no: e, tel: t } : { email: e, tel: t }) });
      res = await r.json();
    } catch { res = null; }
    try {
      setNotice(lookupNotice(res));
      setCases(res?.ok ? (res.cases ?? []) : null);
      if (res?.ok && remember && !byNo) { try { sessionStorage.setItem(KEY, JSON.stringify({ e, t })); } catch { /* 保存できなくても表示は続ける */ } }
      // フォームから押したときだけ、結果（見つからない・エラーのときはその一言）へ移る
      if (remember) setScrollTick((n) => n + 1);
    } finally { setBusy(false); }
  };

  useEffect(() => {
    if (!scrollTick) return;
    const target = cases?.length ? resultRef.current : noticeRef.current;
    target?.scrollIntoView({ behavior: scrollBehavior(), block: cases?.length ? 'start' : 'center' });
  }, [scrollTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // 同じタブで一度確認していれば、開き直しても再表示する
  useEffect(() => {
    try { const s = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (s?.e && s?.t) { setBy('email'); setEmail(s.e); void run(s.e, s.t, false); } } catch { /* なし */ }
  }, []);

  return (
    <div className="space-y-4">
      <form className="card space-y-3 p-5" onSubmit={(ev) => { ev.preventDefault(); void run(by === 'no' ? no : email, tel, true, by === 'no'); }}>
        <h2 className="font-bold text-navy-800">お申し込みの確認</h2>
        <p className="text-sm text-slate-600">{by === 'email' ? 'お申し込み時のメールアドレスと、電話番号の下4桁を入れてください。' : '受付番号と、お申し込み時の電話番号（全桁）を入れてください。'}</p>
        {initialNo && <p className="rounded-lg bg-navy-50 px-3 py-2 text-sm font-bold text-navy-800">受付番号：{initialNo}</p>}
        <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
          {by === 'email' ? (
            <>
              <label className="text-sm font-bold">メールアドレス
                <input className="input mt-1 w-full" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <label className="text-sm font-bold">電話番号の下4桁
                <input className="input mt-1 w-full" inputMode="numeric" pattern="[0-9０-９]{4}" maxLength={4} required value={tel} onChange={(e) => setTel(e.target.value)} />
              </label>
            </>
          ) : (
            <>
              <label className="text-sm font-bold">受付番号
                <input className="input mt-1 w-full" placeholder="例：WB-00012" autoCapitalize="characters" required value={no} onChange={(e) => setNo(e.target.value)} />
              </label>
              <label className="text-sm font-bold">電話番号（全桁）
                <input className="input mt-1 w-full" type="tel" inputMode="tel" autoComplete="tel" required value={tel} onChange={(e) => setTel(e.target.value)} />
              </label>
            </>
          )}
        </div>
        <button type="button" className="block text-sm font-bold text-accent-600 underline" onClick={() => { setBy(by === 'email' ? 'no' : 'email'); setTel(''); setNotice(null); }}>
          {by === 'email' ? 'メールアドレスを入力せずに申し込んだ方（受付番号で確認）' : 'メールアドレスで確認する'}
        </button>
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? '確認しています…' : '申込状況を見る'}</button>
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
