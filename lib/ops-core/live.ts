// 本番の実行環境（サーバーだけ）。通知は本番だけ実際に送る（止めるときは OPS_NOTIFY_MODE=test。config.ts の notifyMode）。
import 'server-only';
import { liveTransport } from '@/lib/leads/transport';
import { notifyMode } from './config';
import type { Ctx, Transport } from './service';
import { SupabaseCoreStore, liveAllowed } from './supabase-store';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** 既存の送信の仕組み（メール）を使う。LINE は個別の宛先の対応が済むまで送らない */
export const opsTransport: Transport = {
  async send(n) {
    if (n.channel === 'line') return { ok: false, error: 'LINEの個別送信は未対応（記録のみ）' };
    const to = n.channel === 'staff' ? liveTransport.opsEmail() : n.to_address;
    if (!to) return { ok: false, error: '宛先が設定されていません' };
    const r = await liveTransport.email(to, n.subject, `<pre style="font-family:inherit;white-space:pre-wrap">${esc(n.body)}</pre>`);
    return { ok: r.ok, error: r.error };
  },
};

export function liveCtx(actor: string): Ctx {
  const mode = notifyMode();
  return { store: new SupabaseCoreStore(), now: () => new Date(), actor, mode, transport: mode === 'live' ? opsTransport : undefined };
}

export { liveAllowed };
