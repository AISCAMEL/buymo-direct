// メール／パスワードでのログインの準備（LINEで登録した会員のメール登録・再設定メール）。サーバー専用。
//
// LINEで登録した会員は、認証上のメールが受信できない仮のもの（line_…@line.noreply.buymo.me）なので、
// 「パスワードをお忘れの方」が使えない。本人が受信できるメールに置き換えると、パスワードでもログインできる。
// 置き換えたあともLINEログインで同じ会員に入れるよう、LINEのユーザーID → 会員ID を ops_settings
// （サーバーだけが読み書きできる表）に控える。会員が自分で書き換えられる user_metadata は、照合には使わない。
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

// ── 確認コード（メールの持ち主かどうかの確認） ──────────────────────────
const CODE_WINDOW_MS = 10 * 60 * 1000;
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 見間違えやすい 0/O・1/I は使わない（32文字）
type CodeInput = { userId: string; currentEmail: string; newEmail: string };

function codeAt(i: CodeInput, slot: number, secret: string): string {
  const mac = createHmac('sha256', secret)
    .update(JSON.stringify(['login-email', i.userId, i.currentEmail.toLowerCase(), i.newEmail.toLowerCase(), slot]))
    .digest();
  return Array.from(mac.subarray(0, 8), (b) => ALPHABET[b % 32]).join('');
}

/** 8文字の確認コード。会員・今のメール・新しいメールの組に固定されるので、変更が済むと使えなくなる。 */
export function makeLoginEmailCode(i: CodeInput, secret: string, now = Date.now()): string {
  return codeAt(i, Math.floor(now / CODE_WINDOW_MS), secret);
}

/** 確認コードが正しいか（発行から20〜30分有効）。 */
export function checkLoginEmailCode(i: CodeInput, code: string, secret: string, now = Date.now()): boolean {
  const input = Buffer.from(code.normalize('NFKC').toUpperCase().replace(/[^0-9A-Z]/g, ''));
  if (!secret || input.length !== 8) return false;
  const slot = Math.floor(now / CODE_WINDOW_MS);
  return [slot, slot - 1, slot - 2].some((s) => timingSafeEqual(Buffer.from(codeAt(i, s, secret)), input));
}

// ── 送りすぎの防止 ────────────────────────────────────────────────
export type SendLog = { at: number; day: string; n: number };
const MIN_INTERVAL_MS = 60_000;
const MAX_PER_DAY = 10;

/** 送ってよければ次の記録を、だめなら null を返す（1分に1通・1日10通まで）。 */
export function nextSend(prev: Partial<SendLog> | null | undefined, now = Date.now()): SendLog | null {
  const day = new Date(now).toISOString().slice(0, 10);
  const n = prev?.day === day ? prev.n ?? 0 : 0;
  if (prev?.at && now - prev.at < MIN_INTERVAL_MS) return null;
  if (n >= MAX_PER_DAY) return null;
  return { at: now, day, n: n + 1 };
}

export const resetLogKey = (email: string) => `pw_reset:${createHash('sha256').update(email.toLowerCase()).digest('hex')}`;
export const codeLogKey = (userId: string) => `login_code:${userId}`;

async function readSetting<T>(svc: SupabaseClient, key: string): Promise<T | null> {
  const { data, error } = await svc.from('ops_settings').select('value').eq('key', key).maybeSingle();
  if (error) throw new Error(`ops_settings: ${error.message}`);
  return (data as { value?: T } | null)?.value ?? null;
}

async function writeSetting(svc: SupabaseClient, key: string, value: unknown): Promise<void> {
  const { error } = await svc.from('ops_settings').upsert({ key, value, updated_at: new Date().toISOString() });
  if (error) throw new Error(`ops_settings: ${error.message}`);
}

/** 送信枠を1つ使う。制限中なら false。 */
export async function takeSendSlot(svc: SupabaseClient, key: string): Promise<boolean> {
  const next = nextSend(await readSetting<SendLog>(svc, key));
  if (!next) return false;
  await writeSetting(svc, key, next);
  return true;
}

// ── LINEのユーザーID → 会員 ───────────────────────────────────────────
const lineKey = (lineUserId: string) => `line_login:${lineUserId}`;

/** メールを置き換える前に必ず控える（控えられなければ例外。置き換えに進まないこと）。 */
export async function saveLineLink(svc: SupabaseClient, lineUserId: string, userId: string): Promise<void> {
  await writeSetting(svc, lineKey(lineUserId), { user_id: userId });
}

/**
 * LINEログインで入る会員の、いまのメール。控えが無ければ null（従来どおり仮のメールで探す）。
 * 控えを読めないときは例外にする（そのまま進むと、別の会員を新しく作ってしまうため）。
 */
export async function linkedLoginEmail(svc: SupabaseClient, lineUserId: string): Promise<string | null> {
  const link = await readSetting<{ user_id?: string }>(svc, lineKey(lineUserId));
  if (!link?.user_id) return null;
  const { data, error } = await svc.auth.admin.getUserById(link.user_id);
  if (error || !data.user?.email) throw new Error(`linked user: ${error?.message ?? 'no email'}`);
  return data.user.email;
}
