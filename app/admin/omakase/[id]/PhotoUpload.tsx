'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { compressImage } from '@/lib/image';
import { createClient } from '@/lib/supabase/client';
import { addOmakasePhotos } from '../actions';

/** お客様から届いた写真を、担当者が出品に追加する */
export function PhotoUpload({ appId, listingId, adminId }: { appId: string; listingId: string; adminId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const add = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    if (!files.length) return;
    if (files.length > 30) { setMsg({ ok: false, text: '写真は1回に30枚まで選べます。' }); return; }
    setBusy(true); setMsg(null);
    const paths: string[] = [];
    let failed = 0;
    try {
      const storage = createClient().storage.from('listing-images');
      for (const [i, f] of files.entries()) {
        try {
          const path = `${adminId}/${listingId}/${Date.now()}-${i}.jpg`;
          const { error } = await storage.upload(path, await compressImage(f), { cacheControl: '3600', contentType: 'image/jpeg' });
          if (error) throw error;
          paths.push(path);
        } catch { failed++; }
      }
      const r = paths.length ? await addOmakasePhotos(appId, paths) : { error: '写真を保存できませんでした' };
      setMsg(r.error ? { ok: false, text: r.error } : { ok: !failed, text: `${paths.length}枚を追加しました${failed ? `（${failed}枚は保存できませんでした）` : ''}` });
      if (!r.error) router.refresh();
    } catch { setMsg({ ok: false, text: '写真を保存できませんでした' }); }
    finally { setBusy(false); }
  };
  return (
    <div>
      <label className="btn-outline cursor-pointer text-sm">{busy ? '保存しています…' : '写真を追加'}<input type="file" accept="image/*" multiple className="sr-only" disabled={busy} onChange={add} /></label>
      {msg && <p role="status" className={`mt-2 text-xs font-bold ${msg.ok ? 'text-emerald-700' : 'text-red-700'}`}>{msg.text}</p>}
    </div>
  );
}
