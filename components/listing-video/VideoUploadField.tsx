'use client';

// 出品フォームの「動画」欄：スマホで撮った動画のアップロード（タップで選択・PCはドラッグ＆ドロップ／貼り付け）
// と、従来どおりの動画URL（YouTube など）の入力。
//
// - 動画は選んだ時点で Storage（listing-images/本人のフォルダ/videos/）へ送り、公開URLを hidden の
//   video_upload_url に入れる。出品の保存時は「アップロード動画 → URL」の順で listings.video_url に入る。
// - アップロード動画があるあいだ、URL 欄は使えない（どちらが掲載されるか迷わないように）。
// - 新規出品では、アップロード済みの動画の URL をこの端末（localStorage）に下書きとして残す（再読み込みで消えない）。
// - 保存前に差し替え・削除した動画は、その場で Storage から消す（保存済みの動画は保存が終わってから親が消す）。

import { useCallback, useEffect, useRef, useState } from 'react';
import { Film, Loader2, RefreshCw, Trash2, UploadCloud, AlertCircle, CheckCircle2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  VIDEO_ACCEPT,
  VIDEO_BUCKET,
  VIDEO_FORMATS_LABEL,
  VIDEO_MAX_MB,
  checkVideoFile,
  formatMb,
  ownVideoPath,
  uploadErrorMessage,
  uploadedVideoPath,
  videoStoragePath,
} from '@/lib/listing-video';

export function videoDraftStorageKey(userId: string, dealerId: string | null) {
  return `listing-video:${userId}:${dealerId ?? 'self'}`;
}

export function clearVideoDraft(key: string | null) {
  if (!key) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* 使えない端末では何もしない */
  }
}

type Upload = { url: string; name?: string; size?: number };

export function VideoUploadField({
  userId,
  savedUrl,
  draftKey,
  onBusyChange,
}: {
  userId: string;
  /** 保存済みの video_url（編集時） */
  savedUrl?: string | null;
  /** 新規出品の下書きキー（編集時は null） */
  draftKey: string | null;
  /** アップロード中かどうか（親は送信ボタンを止める） */
  onBusyChange?: (busy: boolean) => void;
}) {
  const savedIsUpload = !!uploadedVideoPath(savedUrl);
  const [upload, setUpload] = useState<Upload | null>(savedIsUpload && savedUrl ? { url: savedUrl } : null);
  const [typedUrl, setTypedUrl] = useState(savedIsUpload ? '' : savedUrl ?? '');
  const [progress, setProgress] = useState<number | null>(null);
  const [pendingName, setPendingName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [restored, setRestored] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const busy = progress !== null;

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  // 下書きの復元（新規出品のみ・本人の動画だけ）
  useEffect(() => {
    if (!draftKey) return;
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (!raw) return;
      const d = JSON.parse(raw) as Upload;
      if (d && typeof d.url === 'string' && ownVideoPath(d.url, userId)) {
        setUpload(d);
        setRestored(true);
      } else {
        window.localStorage.removeItem(draftKey);
      }
    } catch {
      /* 壊れた下書きは無視 */
    }
  }, [draftKey, userId]);

  const saveDraft = useCallback(
    (u: Upload | null) => {
      if (!draftKey) return;
      try {
        if (u) window.localStorage.setItem(draftKey, JSON.stringify(u));
        else window.localStorage.removeItem(draftKey);
      } catch {
        /* 保存できなくても続けられる */
      }
    },
    [draftKey],
  );

  // まだ出品に保存していない（自分でアップロードした）動画を Storage から消す
  const discardUnsaved = useCallback(
    async (url: string | null | undefined) => {
      if (!url || url === savedUrl) return;
      const path = ownVideoPath(url, userId);
      if (!path) return;
      try {
        await createClient().storage.from(VIDEO_BUCKET).remove([path]);
      } catch {
        /* 消せなくても画面の操作は続ける */
      }
    },
    [savedUrl, userId],
  );

  const handleFile = useCallback(
    async (file: File) => {
      if (busy) return;
      setError(null);
      setRestored(false);
      const check = checkVideoFile(file);
      if (!check.ok) {
        setError(check.error);
        return;
      }
      const supabase = createClient();
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setError('ログインの有効期限が切れました。ページを再読み込みして、もう一度ログインしてください。');
        return;
      }
      const base = process.env.NEXT_PUBLIC_SUPABASE_URL!;
      const path = videoStoragePath(userId, check.ext);
      setPendingName(file.name || '動画');
      setProgress(0);
      // 進み具合を出すため、Storage の REST に XMLHttpRequest で直接送る（RLS は supabase-js と同じく効く）
      const result = await new Promise<{ status: number; body: string }>((resolve) => {
        const xhr = new XMLHttpRequest();
        xhrRef.current = xhr;
        xhr.open('POST', `${base}/storage/v1/object/${VIDEO_BUCKET}/${path}`);
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.setRequestHeader('apikey', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
        xhr.setRequestHeader('Content-Type', check.contentType);
        xhr.setRequestHeader('x-upsert', 'false');
        xhr.setRequestHeader('cache-control', 'max-age=3600');
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) setProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
        };
        xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText ?? '' });
        xhr.onerror = () => resolve({ status: 0, body: '' });
        xhr.onabort = () => resolve({ status: -1, body: '' });
        xhr.send(file);
      });
      xhrRef.current = null;
      setProgress(null);
      setPendingName(null);
      if (result.status === -1) return; // 取り消し
      if (result.status < 200 || result.status >= 300) {
        setError(uploadErrorMessage(result.status, result.body));
        return;
      }
      const { data: pub } = supabase.storage.from(VIDEO_BUCKET).getPublicUrl(path);
      const next: Upload = { url: pub.publicUrl, name: file.name, size: file.size };
      const prev = upload?.url;
      setUpload(next);
      saveDraft(next);
      void discardUnsaved(prev);
    },
    [busy, userId, upload?.url, saveDraft, discardUnsaved],
  );

  // PC：クリップボードからの貼り付け（Ctrl+V / ⌘V）。動画ファイルが入っているときだけ受け取り、
  // 文字の貼り付けなど、それ以外はブラウザの通常の動きのまま（入力欄への貼り付けを邪魔しない）。
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const files = Array.from(e.clipboardData?.files ?? []);
      const video = files.find((f) => f.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(f.name));
      if (!video) return;
      e.preventDefault();
      void handleFile(video);
    }
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [handleFile]);

  useEffect(() => () => xhrRef.current?.abort(), []);

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) void handleFile(f);
  }

  function onDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length === 0) return;
    const video = files.find((f) => f.type.startsWith('video/')) ?? files[0];
    void handleFile(video);
  }

  function removeVideo() {
    if (!upload) return;
    if (!window.confirm('この動画を削除しますか？')) return;
    const prev = upload.url;
    setUpload(null);
    setRestored(false);
    saveDraft(null);
    void discardUnsaved(prev);
  }

  function cancelUpload() {
    xhrRef.current?.abort();
  }

  return (
    <div className="space-y-3" id="listing-video">
      <div>
        <div className="mb-1 flex flex-wrap items-baseline gap-x-2">
          <span className="label mb-0">動画（任意）</span>
          <span className="text-xs text-slate-500">
            {VIDEO_FORMATS_LABEL}／{VIDEO_MAX_MB}MBまで・1本
          </span>
        </div>

        {/* アップロード動画は video_url より優先される */}
        <input type="hidden" name="video_upload_url" value={upload?.url ?? ''} />

        {upload ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <video
              key={upload.url}
              src={upload.url}
              controls
              playsInline
              preload="metadata"
              className="aspect-video w-full rounded-lg bg-black"
            >
              お使いのブラウザは動画再生に対応していません。
            </video>
            <p className="mt-2 flex items-start gap-1.5 text-xs text-emerald-700" role="status">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-all">
                {restored ? '前回アップロードした動画を読み込みました。' : 'アップロードしました。'}
                {upload.name ? `（${upload.name}${upload.size ? `・${formatMb(upload.size)}` : ''}）` : ''}
                出品を保存すると車両ページに掲載されます。
              </span>
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50">
                <RefreshCw className="h-4 w-4" aria-hidden="true" /> 差し替える
              </button>
              <button type="button" onClick={removeVideo} disabled={busy} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-rose-200 bg-white px-4 text-sm font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50">
                <Trash2 className="h-4 w-4" aria-hidden="true" /> 削除
              </button>
            </div>
          </div>
        ) : (
          <div
            role="button"
            tabIndex={0}
            aria-label="動画を選ぶ（タップ・クリック、またはここにドラッグ＆ドロップ）"
            aria-disabled={busy}
            onClick={() => !busy && inputRef.current?.click()}
            onKeyDown={(e) => {
              if (!busy && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (!busy) setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className={`flex min-h-[140px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-5 text-center transition focus:outline-none focus:ring-2 focus:ring-navy-400 ${
              dragOver ? 'border-navy-500 bg-navy-50' : 'border-slate-300 bg-white hover:border-navy-400 hover:bg-slate-50'
            }`}
          >
            {busy ? (
              <div className="w-full max-w-xs" role="status" aria-live="polite">
                <p className="flex items-center justify-center gap-2 text-sm font-bold text-navy-700">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> アップロード中… {progress}%
                </p>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-navy-500 transition-all" style={{ width: `${progress}%` }} />
                </div>
                {pendingName && <p className="mt-1 truncate text-xs text-slate-500">{pendingName}</p>}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    cancelUpload();
                  }}
                  className="mt-2 text-xs font-bold text-slate-500 underline"
                >
                  中止する
                </button>
              </div>
            ) : (
              <>
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-navy-50 text-navy-600">
                  <Film className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-sm font-black text-navy-800">スマホで撮った動画をそのまま追加</span>
                <span className="text-xs text-slate-500">
                  タップして撮影・写真ライブラリ・ファイルから選択
                  <span className="hidden sm:inline">／ここにドラッグ＆ドロップ、またはコピーして貼り付け（Ctrl+V）</span>
                </span>
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-navy-500 px-4 py-1.5 text-xs font-bold text-white">
                  <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" /> 動画を選ぶ
                </span>
              </>
            )}
          </div>
        )}

        <input ref={inputRef} type="file" accept={VIDEO_ACCEPT} className="hidden" onChange={onPick} aria-hidden="true" tabIndex={-1} />

        {error && (
          <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700" role="alert">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}
        <p className="mt-1 text-xs text-slate-400">
          外装の一周・エンジン始動音・内装などを30秒前後で撮ると伝わりやすくなります。{VIDEO_MAX_MB}MBを超える場合は、YouTubeなどに上げて下のURL欄をお使いください。
        </p>
      </div>

      <div>
        <label className="label" htmlFor="listing-video-url">動画URL（YouTube など）</label>
        <input
          id="listing-video-url"
          name="video_url"
          type="url"
          className="input disabled:bg-slate-100 disabled:text-slate-400"
          value={typedUrl}
          onChange={(e) => setTypedUrl(e.target.value)}
          disabled={!!upload}
          placeholder="https://www.youtube.com/watch?v=..."
        />
        <p className="mt-0.5 text-xs text-slate-400">
          {upload
            ? 'アップロードした動画を掲載します（URLより優先）。URLを使う場合は、上の動画を削除してください。'
            : 'アップロードした動画とURLの両方がある場合は、アップロードした動画を掲載します。'}
        </p>
      </div>
    </div>
  );
}
