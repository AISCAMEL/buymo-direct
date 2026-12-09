// LINEログインの state（なりすまし防止の合言葉）に、戻り先と発行時刻を署名して入れる。
// LINEアプリに切り替わってから別のブラウザ（LINEの中のブラウザなど）に戻ってくると、
// 確認用Cookieが無くなって「認証に失敗」になるため、Cookieが無いときは署名で確かめる。
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

const MAX_AGE_MS = 15 * 60 * 1000; // 15分（同意画面でゆっくり読んでも大丈夫なように）

function b64url(s: string): string {
  return Buffer.from(s, 'utf8').toString('base64url');
}

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

/** returnOrigin：プレビュー環境から中継したとき、認証後に戻すアドレス（署名に含めて書き換えを防ぐ） */
export function makeOAuthState(redirect: string, secret: string, now = Date.now(), returnOrigin?: string): string {
  const payload = b64url(JSON.stringify({ n: randomUUID(), r: redirect, t: now, ...(returnOrigin ? { o: returnOrigin } : {}) }));
  return `${payload}.${sign(payload, secret)}`;
}

/** 署名が正しく、期限内なら戻り先を返す。だめなら null。 */
export function readOAuthState(state: string | null | undefined, secret: string, now = Date.now()): { redirect: string; returnOrigin?: string } | null {
  if (!state || !secret) return null;
  const [payload, mac] = state.split('.');
  if (!payload || !mac) return null;
  const expect = sign(payload, secret);
  const a = Buffer.from(mac);
  const b = Buffer.from(expect);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { r?: string; t?: number; o?: string };
    if (typeof d.t !== 'number' || now - d.t > MAX_AGE_MS || d.t - now > 60_000) return null;
    const r = typeof d.r === 'string' && d.r.startsWith('/') && !d.r.startsWith('//') ? d.r : '/';
    return { redirect: r, ...(typeof d.o === 'string' && d.o ? { returnOrigin: d.o } : {}) };
  } catch {
    return null;
  }
}
