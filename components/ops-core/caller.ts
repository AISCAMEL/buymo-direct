'use client';
// 画面から操作を呼ぶ口。テストモード（sandbox）はブラウザの中だけで完結し、本番DBには一切書き込まない。
import { MemoryCoreStore, type MemoryData } from '@/lib/ops-core/store';
import { ADMIN_METHODS, applyFromArgs } from '@/lib/ops-core/rpc';
import { seedAll } from '@/lib/ops-core/seed';
import type { Ctx } from '@/lib/ops-core/service';

export type Caller = (method: string, args?: Record<string, unknown>) => Promise<unknown>;
const KEY = 'buymo-ops-sandbox-v1';

function load(): MemoryData | null {
  try { const s = localStorage.getItem(KEY); return s ? (JSON.parse(s) as MemoryData) : null; } catch { return null; }
}
function save(store: MemoryCoreStore) {
  try { localStorage.setItem(KEY, JSON.stringify(store.toJSON())); } catch { /* 保存できなくても画面は動く */ }
}
const ctxOf = (store: MemoryCoreStore): Ctx => ({ store, now: () => new Date(), actor: 'テスト担当', mode: 'test' });

export function sandboxCaller(): Caller {
  return async (method, args = {}) => {
    let data = load();
    if (method === 'reset') data = null;
    const store = new MemoryCoreStore(data ?? undefined);
    const c = ctxOf(store);
    if (!data) await seedAll(c);
    let result: unknown = null;
    if (method === 'apply') result = await applyFromArgs(c, { ...args, source: 'test' });
    else if (method !== 'reset') {
      const fn = ADMIN_METHODS[method];
      if (!fn) throw new Error('この操作はありません');
      result = await fn(c, args);
    }
    save(store);
    return result;
  };
}

export function liveCaller(): Caller {
  return async (method, args = {}) => {
    const r = await fetch('/api/ops', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ method, args }) });
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean; result?: unknown; error?: string };
    if (!r.ok || !j.ok) throw new Error(j.error || '処理できませんでした');
    return j.result;
  };
}

/** ファイルの SHA-256（16進）。締結書面の改ざん確認用 */
export async function sha256Hex(file: Blob): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
