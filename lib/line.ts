// LINE との連動（ミニアプリ＝LIFF と、公式LINEへのお知らせ）。
//
// 環境変数:
//   NEXT_PUBLIC_LIFF_ID          … LIFF ID（未設定なら BUYMO の LIFF を使う）
//   LINE_MESSAGING_ACCESS_TOKEN  … 公式LINE「BUYMO」のチャネルアクセストークン（長期）。
//                                  入れると、サイトのお知らせ（新着メッセージ・査定結果・取引の進み）を LINE にも送る。
//                                  未設定なら LINE には送らない（サイト内のお知らせ・メールはそのまま）。
import { createServiceClient } from '@/lib/supabase/service';

const DEFAULT_LIFF_ID = '2011748468-9v7ikPEB';

export function liffId(): string {
  return process.env.NEXT_PUBLIC_LIFF_ID || DEFAULT_LIFF_ID;
}

/** LIFF ID の前半（チャネルID）。ID トークンの検証に使う。 */
export function liffChannelId(): string {
  return liffId().split('-')[0];
}

/** LINE で開くと、ミニアプリにログインした状態で path を開くURL。 */
export function liffUrl(path = '/'): string {
  const base = `https://liff.line.me/${liffId()}`;
  return path && path !== '/' ? `${base}?to=${encodeURIComponent(path)}` : base;
}

// LINEログインで作った会員のメールは line_<LINEのユーザーID>@line.noreply.buymo.me
const LINE_EMAIL = /^line_(U[0-9a-f]{32})@line\.noreply\.buymo\.me$/i;

export function lineEmailFor(lineUserId: string): string {
  return `line_${lineUserId}@line.noreply.buymo.me`;
}

export function lineUserIdFromEmail(email?: string | null): string | null {
  const m = email ? LINE_EMAIL.exec(email) : null;
  // 認証側でメールは小文字になる。LINEのユーザーIDは先頭が大文字の U（大文字・小文字が違うと送れない・照合できない）
  return m ? 'U' + m[1].slice(1).toLowerCase() : null;
}

/** 戻り先をサイト内の安全なパスに限る（外部URL・//host は拒否）。 */
export function safePath(raw?: string | null, fallback = '/line'): string {
  const v = (raw ?? '').trim();
  if (!v.startsWith('/') || v.startsWith('//') || v.startsWith('/\\')) return fallback;
  return v;
}

export function isLinePushConfigured(): boolean {
  return !!process.env.LINE_MESSAGING_ACCESS_TOKEN;
}

/** 公式LINE のメッセージ本文（1通・2000字まで）。リンクはミニアプリで開く。 */
export function linePushText(p: { title: string; body?: string; url?: string | null }): string {
  const lines = [`【BUYMO】${p.title}`];
  if (p.body) lines.push(p.body.length > 300 ? p.body.slice(0, 300) + '…' : p.body);
  if (p.url) lines.push('', '▼ 開く', p.url.startsWith('/') ? liffUrl(p.url) : p.url);
  return lines.join('\n').slice(0, 2000);
}

/**
 * サイトの会員に、公式LINE でお知らせを送る（ベストエフォート・例外を投げない）。
 * LINEログインの会員だけが対象。トークンが未設定・ブロック中などは何もしない。
 */
export async function pushLineToUser(userId: string, p: { title: string; body?: string; url?: string | null }): Promise<void> {
  const token = process.env.LINE_MESSAGING_ACCESS_TOKEN;
  if (!token || !userId) return;
  try {
    const svc = createServiceClient();
    const { data } = await svc.auth.admin.getUserById(userId);
    const u = data?.user;
    const to = (u?.user_metadata as { line_user_id?: string } | undefined)?.line_user_id || lineUserIdFromEmail(u?.email);
    if (!to) return;
    await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ to, messages: [{ type: 'text', text: linePushText(p) }] }),
    });
  } catch {
    /* LINE への送信失敗はサイトの動きを止めない */
  }
}
