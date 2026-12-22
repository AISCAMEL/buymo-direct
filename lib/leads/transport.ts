// 申込の一元管理：外部への送信（差し替え可能。テストでは偽物を使い、実在のお客様には送らない）。
import { sendEmail, opsEmail as opsEmailAddr } from '@/lib/email';
import { postSlack, slackWebhookUrl } from '@/lib/kaitori-lead';
import { DEFAULT_GAS_LEAD_URL } from '@/lib/gas-lead';
import { createServiceClient } from '@/lib/supabase/service';
import { lineUserIdFromEmail } from '@/lib/line';

/** 送信結果。skipped＝送り先が未設定などで送らなかった（失敗ではないが記録する） */
export type SendResult = { ok: boolean; skipped?: boolean; error?: string; data?: Record<string, unknown>;
  /** 今は送らない（夜間など）。この日時まで待って、回数に数えずにもう一度試す */
  deferUntil?: string };

export type Transport = {
  email(to: string, subject: string, html: string, opts?: { idempotencyKey?: string; headers?: Record<string, string> }): Promise<SendResult>;
  /** 運営の通知先メール（未設定なら null） */
  opsEmail(): string | null;
  slackConfigured(): boolean;
  slack(payload: { text: string; blocks?: unknown[] }): Promise<SendResult>;
  gasConfigured(): boolean;
  gas(body: Record<string, unknown>): Promise<SendResult>;
  /** サイト会員（LINEログイン）の公式LINEへ送る */
  line(userId: string, text: string): Promise<SendResult>;
  site(): string;
};

function gasUrl(): string | null {
  const url = process.env.GAS_LEAD_URL ?? DEFAULT_GAS_LEAD_URL;
  return url && url !== 'off' ? url : null;
}

export const liveTransport: Transport = {
  async email(to, subject, html, opts) {
    const r = await sendEmail({ to, subject, html, ...opts });
    return r.ok ? { ok: true } : { ok: false, skipped: r.skipped, error: r.skipped ? 'メール送信が未設定（RESEND_API_KEY・EMAIL_FROM）' : r.error };
  },
  opsEmail: () => opsEmailAddr(),
  slackConfigured: () => !!slackWebhookUrl(),
  async slack(payload) {
    if (!slackWebhookUrl()) return { ok: false, skipped: true, error: 'SLACK_KAITORI_WEBHOOK_URL 未設定' };
    return postSlack(payload);
  },
  gasConfigured: () => !!gasUrl(),
  async gas(body) {
    const url = gasUrl();
    if (!url) return { ok: false, skipped: true, error: 'GAS_LEAD_URL=off' };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12_000);
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow', signal: ctrl.signal });
      const t = await res.text();
      if (!res.ok) return { ok: false, error: `GAS ${res.status}: ${t.slice(0, 160)}` };
      let data: Record<string, unknown>;
      try { data = JSON.parse(t) as Record<string, unknown>; } catch { return { ok: false, error: `GAS の応答が読めません: ${t.slice(0, 120)}` }; }
      // 本番の案件ボード（v7）は失敗を { status: 'error', message } で返す。旧版は { ok: false, error }
      if (data.ok === false || data.status === 'error') return { ok: false, error: `GAS: ${String(data.error ?? data.message ?? 'error').slice(0, 160)}`, data };
      return { ok: true, data };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? (e.name === 'AbortError' ? 'GAS タイムアウト' : e.message) : String(e) };
    } finally {
      clearTimeout(timer);
    }
  },
  async line(userId, text) {
    const token = process.env.LINE_MESSAGING_ACCESS_TOKEN;
    if (!token) return { ok: false, skipped: true, error: 'LINE_MESSAGING_ACCESS_TOKEN 未設定' };
    try {
      const { data } = await createServiceClient().auth.admin.getUserById(userId);
      const u = data?.user;
      const to = (u?.user_metadata as { line_user_id?: string } | undefined)?.line_user_id || lineUserIdFromEmail(u?.email);
      if (!to) return { ok: false, skipped: true, error: 'LINE未連携の会員' };
      const res = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ to, messages: [{ type: 'text', text: text.slice(0, 2000) }] }),
      });
      if (!res.ok) return { ok: false, error: `LINE ${res.status}: ${(await res.text()).slice(0, 160)}` };
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  },
  site: () => (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://buymo.me').replace(/\/$/, ''),
};
