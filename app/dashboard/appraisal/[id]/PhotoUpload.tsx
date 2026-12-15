'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { addPhotoAction } from './actions';

/** 足りない写真を1枚ずつ送る（保存は既存の査定写真のアップロードを使う） */
export function PhotoUpload({ id, labels }: { id: string; labels: string[] }) {
  const router = useRouter();
  const [caption, setCaption] = useState(labels[0] ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true); setMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', file); fd.append('sid', id);
      const res = await fetch('/api/appraisal/upload', { method: 'POST', body: fd });
      const j = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!j.url) { setMsg(j.error ?? '送れませんでした。もう一度お試しください。'); return; }
      const r = await addPhotoAction(id, j.url, caption);
      setMsg(r.ok ? `「${caption}」を受け付けました。担当者が確認します。` : '登録できませんでした。お電話かLINEでもお送りいただけます。');
      router.refresh();
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 p-3">
      <label className="block text-sm font-bold">
        写真の種類
        <select value={caption} onChange={(e) => setCaption(e.target.value)} className="input mt-1 w-full">
          {labels.map((l) => <option key={l} value={l}>{l}</option>)}
          <option value="傷・気になる箇所">傷・気になる箇所</option>
        </select>
      </label>
      <input type="file" accept="image/*" capture="environment" onChange={onFile} disabled={busy} className="block w-full text-sm" />
      <p className="text-xs text-slate-500">ナンバープレート・ご家族などが写らないようにお願いします（写っていた場合は担当者が加工・差し替えます）。</p>
      {msg && <p className="text-sm text-navy-700" role="status">{msg}</p>}
    </div>
  );
}
