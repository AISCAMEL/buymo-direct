// Square Payments API（REST）ラッパー。SDK 依存なしで fetch 実行。
// 必要な環境変数:
//   SQUARE_ACCESS_TOKEN              … サーバ用アクセストークン（秘匿）
//   SQUARE_ENVIRONMENT               … 'sandbox'（既定）| 'production'
//   SQUARE_LOCATION_ID               … ロケーションID
//   SQUARE_WEBHOOK_SIGNATURE_KEY     … Webhook 署名検証キー
//   NEXT_PUBLIC_SQUARE_APPLICATION_ID … Web Payments SDK 用（クライアント）
//   NEXT_PUBLIC_SQUARE_LOCATION_ID    … 同上
//
// 未設定時は isSquareConfigured()=false を返し、呼び出し側はデモ（無課金）動作に
// フォールバックする。

import { createHash } from 'node:crypto';

const SQUARE_VERSION = '2024-10-17';

/** 重複防止キー。Square は決済・返金のキーを45文字までしか受け付けないため、短く固定長にする。 */
export function squareKey(...parts: (string | number)[]): string {
  return createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 40);
}

/** 決済に残すメモ。Webhook で取引を探すときの手がかりにもなる。 */
export function escrowNote(escrowId: string): string {
  return `BUYMO escrow ${escrowId}`;
}
export function escrowIdFromNote(note: unknown): string | null {
  const m = typeof note === 'string' ? note.match(/BUYMO escrow ([0-9a-f]{8}-[0-9a-f-]{27})/i) : null;
  return m ? m[1].toLowerCase() : null;
}

export function isSquareConfigured(): boolean {
  return !!(process.env.SQUARE_ACCESS_TOKEN && process.env.SQUARE_LOCATION_ID);
}

function apiBase(): string {
  return process.env.SQUARE_ENVIRONMENT === 'production'
    ? 'https://connect.squareup.com'
    : 'https://connect.squareupsandbox.com';
}

export interface SquarePaymentResult {
  ok: boolean;
  paymentId?: string;
  error?: string;
}

/**
 * Webhook 署名を検証する。
 * Square は HMAC-SHA256(key, url + body) を Base64 エンコードして送信する。
 * SQUARE_WEBHOOK_SIGNATURE_KEY が未設定の場合：
 *   - 本番(NODE_ENV=production)では検証失敗として拒否（fail-closed・セキュリティ）
 *   - 開発時のみスキップを許可
 */
export async function verifySquareWebhook(
  body: string,
  signature: string,
  url: string
): Promise<boolean> {
  const sigKey = process.env.SQUARE_WEBHOOK_SIGNATURE_KEY;
  if (!sigKey) {
    if (process.env.NODE_ENV === 'production') {
      console.error('[Square webhook] SQUARE_WEBHOOK_SIGNATURE_KEY 未設定のため本番では検証を拒否します');
      return false; // fail-closed
    }
    return true; // 開発時のみスキップ
  }

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(sigKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const data = encoder.encode(url + body);
  const sig = await crypto.subtle.sign('HMAC', key, data);
  const computed = btoa(String.fromCharCode(...new Uint8Array(sig)));
  return computed === signature;
}

/**
 * Square Online Checkout で決済リンクを生成する。
 * 購入者は Square ホスト型ページにリダイレクトしてカード情報を入力する。
 * 未設定時はモック URL を返す。
 */
export async function createPaymentLink(
  amount: number,
  orderId: string,
  description: string,
  /** 何回目の支払いか（2回払い）。回ごと・金額ごとに別のリンクを作る。 */
  stage: 1 | 2 = 1
): Promise<{ url: string; paymentId: string; squareOrderId: string }> {
  if (!isSquareConfigured()) {
    const demoId = `demo-${Date.now()}`;
    return {
      url: `/escrow/${orderId}?demo=payment`,
      paymentId: demoId,
      squareOrderId: demoId,
    };
  }

  const res = await fetch(`${apiBase()}/v2/online-checkout/payment-links`, {
    method: 'POST',
    headers: {
      'Square-Version': SQUARE_VERSION,
      Authorization: `Bearer ${process.env.SQUARE_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      idempotency_key: squareKey('paylink', orderId, stage, amount),
      payment_note: escrowNote(orderId),
      order: {
        location_id: process.env.SQUARE_LOCATION_ID,
        line_items: [
          {
            name: description.slice(0, 500),
            quantity: '1',
            base_price_money: {
              amount,
              currency: 'JPY',
            },
          },
        ],
      },
    }),
  });

  const json = await res.json();
  if (!res.ok) {
    const msg = json?.errors?.[0]?.detail ?? `Square error (${res.status})`;
    throw new Error(msg);
  }

  return {
    url: json.payment_link.url as string,
    paymentId: json.payment_link.id as string,
    // 決済完了 Webhook の payment.order_id と突き合わせるための Order ID
    squareOrderId: (json.payment_link.order_id as string) ?? (json.payment_link.id as string),
  };
}

/**
 * カードトークン（Web Payments SDK の sourceId）で支払いを作成。
 * JPY は最小単位＝1円なので amountYen をそのまま渡す。
 */
export async function createSquarePayment(params: {
  sourceId: string;
  amountYen: number;
  idempotencyKey: string;
  note?: string;
}): Promise<SquarePaymentResult> {
  if (!isSquareConfigured()) {
    return { ok: false, error: 'Square is not configured' };
  }

  try {
    const res = await fetch(`${apiBase()}/v2/payments`, {
      method: 'POST',
      headers: {
        'Square-Version': SQUARE_VERSION,
        Authorization: `Bearer ${process.env.SQUARE_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        source_id: params.sourceId,
        idempotency_key: params.idempotencyKey,
        amount_money: { amount: params.amountYen, currency: 'JPY' },
        location_id: process.env.SQUARE_LOCATION_ID,
        note: params.note?.slice(0, 500),
      }),
    });

    const json = await res.json();
    if (!res.ok) {
      const msg = json?.errors?.[0]?.detail ?? `Square error (${res.status})`;
      return { ok: false, error: msg };
    }
    return { ok: true, paymentId: json?.payment?.id };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Square request failed' };
  }
}

/**
 * Square 決済を返金する。キャンセル時に呼び出す。
 * amountYen を省略すると全額返金。
 */
export async function refundSquarePayment(params: {
  paymentId: string;
  amountYen: number;
  idempotencyKey: string;
  reason?: string;
}): Promise<SquarePaymentResult> {
  if (!isSquareConfigured()) {
    return { ok: false, error: 'Square is not configured' };
  }

  try {
    const res = await fetch(`${apiBase()}/v2/refunds`, {
      method: 'POST',
      headers: {
        'Square-Version': SQUARE_VERSION,
        Authorization: `Bearer ${process.env.SQUARE_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        idempotency_key: params.idempotencyKey,
        payment_id: params.paymentId,
        amount_money: { amount: params.amountYen, currency: 'JPY' },
        reason: params.reason?.slice(0, 192),
      }),
    });

    const json = await res.json();
    if (!res.ok) {
      const msg = json?.errors?.[0]?.detail ?? `Square refund error (${res.status})`;
      return { ok: false, error: msg };
    }
    return { ok: true, paymentId: json?.refund?.id };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Square refund failed' };
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function squareGet(path: string): Promise<{ ok: true; json: any } | { ok: false; notFound: boolean; error: string }> {
  try {
    const res = await fetch(`${apiBase()}${path}`, {
      headers: { 'Square-Version': SQUARE_VERSION, Authorization: `Bearer ${process.env.SQUARE_ACCESS_TOKEN}` },
    });
    if (!res.ok) return { ok: false, notFound: res.status === 404, error: `Square error (${res.status})` };
    return { ok: true, json: await res.json() };
  } catch (e) {
    return { ok: false, notFound: false, error: e instanceof Error ? e.message : 'Square request failed' };
  }
}

/** 保存済みの番号（Order ID か Payment ID）から、実際の Payment ID 群を調べる。 */
async function resolvePaymentIds(storedId: string): Promise<{ ids: string[]; error?: string }> {
  const o = await squareGet(`/v2/orders/${encodeURIComponent(storedId)}`);
  if (o.ok) {
    const tenders = (o.json?.order?.tenders ?? []) as { id?: string; payment_id?: string }[];
    return { ids: tenders.map((t) => t.payment_id ?? t.id).filter(Boolean) as string[] };
  }
  // 注文として見つからないときは決済番号とみなす。通信の失敗は「入金なし」と区別する
  return o.notFound || o.error.includes('(400)') ? { ids: [storedId] } : { ids: [], error: o.error };
}

/**
 * 保存済みの番号から、実際に受け取った決済を全額返金する。
 * カード直接入力（Payment ID）／決済リンク（Order ID）、1回払い／2回払いのどれにも対応。
 * 金額は Square から取得するので、画面側の計算のずれで過不足が出ない。
 * 1件でも失敗したら errors に入る（呼び出し側で運営に知らせる）。
 */
export async function refundByStoredIds(params: {
  storedIds: string[];
  keyBase: string;
  reason?: string;
}): Promise<{ refunded: number; errors: string[] }> {
  if (!isSquareConfigured()) return { refunded: 0, errors: ['決済サービスが未設定です'] };

  const errors: string[] = [];
  const paymentIds = new Set<string>();
  for (const sid of params.storedIds.filter(Boolean)) {
    const r = await resolvePaymentIds(sid);
    if (r.error) errors.push(`${sid}: ${r.error}`);
    r.ids.forEach((id) => paymentIds.add(id));
  }

  let refunded = 0;
  for (const pid of paymentIds) {
    const got = await squareGet(`/v2/payments/${encodeURIComponent(pid)}`);
    if (!got.ok) {
      errors.push(`${pid}: ${got.error}`);
      continue;
    }
    const p = got.json?.payment as { status?: string; amount_money?: { amount?: number }; refunded_money?: { amount?: number } } | undefined;
    if (p?.status !== 'COMPLETED') continue; // 支払われていない決済は返金の対象外
    const rest = (p.amount_money?.amount ?? 0) - (p.refunded_money?.amount ?? 0);
    if (rest <= 0) continue; // 返金済み
    const r = await refundSquarePayment({
      paymentId: pid,
      amountYen: rest,
      idempotencyKey: squareKey('refund', params.keyBase, pid),
      reason: params.reason,
    });
    if (r.ok) refunded += 1;
    else errors.push(`${pid}: ${r.error ?? '返金に失敗しました'}`);
  }
  return { refunded, errors };
}
