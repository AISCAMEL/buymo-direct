// 出品写真の下書きを「この端末の中だけ」に保存する（IndexedDB）。
// サーバーへは何も送らない。出品が完了したら消す。写真は縮小・EXIF除去済みのJPEGで持つ。

import { parseDraft, type PhotoDraft } from '@/lib/photo-flow';
import { withTimeout } from '@/lib/with-timeout';

const DB_NAME = 'buymo-listing-draft';
const STORE = 'photo-drafts';

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null); // プライベートモード等で使えない端末では保存しない
    }
  });
}

// 端末の保存領域が応答しないことがある（スマホのブラウザで起きる）。待ち続けず、保存なしとして進む
const WAIT_MS = 8000;

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>, ms = WAIT_MS): Promise<T | undefined> {
  return withTimeout(() => runTx(mode, fn), ms, 'photo draft timeout').catch(() => undefined);
}

async function runTx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await openDb();
  if (!db) return undefined;
  try {
    return await new Promise<T | undefined>((resolve) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => resolve(undefined);
      tx.onabort = () => resolve(undefined);
    });
  } catch {
    return undefined;
  } finally {
    db.close();
  }
}

export async function loadPhotoDraft(key: string): Promise<PhotoDraft | null> {
  const raw = await run('readonly', (s) => s.get(key));
  const draft = parseDraft(raw);
  if (raw && !draft) void clearPhotoDraft(key); // 古い・壊れた下書きは片付ける
  return draft;
}

/** 保存できたら true（容量不足などで失敗しても画面の操作は止めない）。 */
export async function savePhotoDraft(key: string, draft: PhotoDraft): Promise<boolean> {
  const r = await run('readwrite', (s) => s.put(draft, key));
  return r !== undefined;
}

export async function clearPhotoDraft(key: string): Promise<void> {
  await run('readwrite', (s) => s.delete(key), 3000);
}
