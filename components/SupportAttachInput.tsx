'use client';

// 査定書（ユーストカーハイパーの画面・PDF）の添付。アップロードしたURLを hidden に入れて送る。
import { useState } from 'react';
import { Loader2, Paperclip, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export function SupportAttachInput({ name = 'attachment_url' }: { name?: string }) {
  const [url, setUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { setErr('10MBまでのファイルにしてください'); return; }
    setBusy(true); setErr(null);
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      const path = `dealer-support/${user?.id ?? 'anon'}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage.from('maintenance-docs').upload(path, file, { contentType: file.type || undefined });
      if (error) throw error;
      const { data } = supabase.storage.from('maintenance-docs').getPublicUrl(path);
      setUrl(data.publicUrl);
      setFileName(file.name);
    } catch {
      setErr('添付できませんでした。画像（JPG・PNG）かPDFでお試しください');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <input type="hidden" name={name} value={url} />
      {url ? (
        <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          <Paperclip className="h-4 w-4" /><span className="truncate">{fileName}</span>
          <button type="button" onClick={() => { setUrl(''); setFileName(''); }} className="ml-auto" aria-label="添付を外す"><X className="h-4 w-4" /></button>
        </p>
      ) : (
        <label className="btn-outline cursor-pointer text-sm">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
          査定書を添付（画像・PDF）
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={onPick} className="hidden" disabled={busy} />
        </label>
      )}
      {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
    </div>
  );
}
