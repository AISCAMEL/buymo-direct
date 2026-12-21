// 取引メッセージ画面（components/MessageThread.tsx）で使う純粋な処理。
import type { Message } from '@/lib/types';

/** 既存の一覧に、届いた分（送信の結果・Realtime・画面の描き直し）を重複なく時刻順で合わせる。 */
export function mergeMessages(prev: Message[], incoming: Message[]): Message[] {
  const known = new Set(prev.map((m) => m.id));
  const added = incoming.filter((m) => m?.id && !known.has(m.id));
  if (added.length === 0) return prev;
  return [...prev, ...added].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
}

/** 送信ごとに付ける番号（messages.id になる）。同じ番号での再送は、サーバー側で1件にまとまる。 */
export function newMessageId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // randomUUID は https / localhost だけで使えるため、それ以外の環境用
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** 返事が来ないまま待ち続けないための時間切れ。 */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([
    p,
    new Promise<never>((_, reject) => { t = setTimeout(() => reject(new Error('timeout')), ms); }),
  ]).finally(() => clearTimeout(t));
}
