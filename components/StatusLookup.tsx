'use client';
import { useEffect, useState } from 'react';
import type { StatusCase } from '@/lib/case-status';
import { StatusCard } from '@/components/StatusTimeline';

const KEY = 'buymo_status_lookup';

/** メール＋携帯番号の下4桁で申込状況を見る（旧会員ページと同じ照合） */
export function StatusLookup({ initialEmail = '' }: { initialEmail?: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [tel, setTel] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [cases, setCases] = useState<StatusCase[] | null>(null);

  const run = async (e: string, t: string, remember: boolean) => {
    setBusy(true); setErr(null);
    try {
      const r = await fetch('/api/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: e, tel: t }) });
      const j = await r.json();
      if (!j.ok) { setErr(j.error ?? '確認できませんでした'); setCases(null); return; }
      setCases(j.cases);
      if (remember) { try { sessionStorage.setItem(KEY, JSON.stringify({ e, t })); } catch { /* 保存できなくても表示は続ける */ } }
    } catch { setErr('通信に失敗しました。時間をおいてもう一度お試しください。'); } finally { setBusy(false); }
  };

  // 同じタブで一度確認していれば、開き直しても再表示する
  useEffect(() => {
    try { const s = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (s?.e && s?.t) { setEmail(s.e); void run(s.e, s.t, false); } } catch { /* なし */ }
  }, []);

  return (
    <div className="space-y-4">
      <form className="card space-y-3 p-5" onSubmit={(ev) => { ev.preventDefault(); void run(email, tel, true); }}>
        <h2 className="font-bold text-navy-800">お申し込みの確認</h2>
        <p className="text-sm text-slate-600">お申し込み時のメールアドレスと、携帯電話番号の下4桁を入れてください。</p>
        <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
          <label className="text-sm font-bold">メールアドレス
            <input className="input mt-1 w-full" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="text-sm font-bold">携帯番号の下4桁
            <input className="input mt-1 w-full" inputMode="numeric" pattern="[0-9０-９]{4}" maxLength={4} required value={tel} onChange={(e) => setTel(e.target.value)} />
          </label>
        </div>
        {err && <p className="text-sm text-red-700">{err}</p>}
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? '確認しています…' : '申込状況を見る'}</button>
      </form>
      {cases && (cases.length ? cases.map((c) => <StatusCard key={`${c.kind}-${c.id}`} c={c} />) : <p className="text-sm text-slate-500">お申し込みは見つかりませんでした。</p>)}
    </div>
  );
}
