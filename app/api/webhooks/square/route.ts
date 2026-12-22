import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { verifySquareWebhook, escrowIdFromNote } from '@/lib/square';
import { settleSquarePayment } from '@/lib/escrow-payment';
import { notifyPaymentHeld } from '@/lib/escrow-service';
import { alertOps } from '@/lib/ops-alert';
import { createServiceClient } from '@/lib/supabase/service';

// Square 決済の唯一の Webhook エンドポイント。
// Square Developer Dashboard > Webhooks > Endpoint URL に
//   https://<your-domain>/api/webhooks/square
// を登録し、以下のイベントを購読してください:
//   payment.created  payment.updated  refund.created  refund.updated
//
// ※ Square は「payment.completed / payment.failed」というイベントは送りません。
//    決済の成否は payment.updated（または payment.created）の
//    data.object.payment.status（COMPLETED / FAILED / CANCELED）で判定します。
//    1決済につき payment.updated が複数回届くことがあるため、処理は冪等にしています。
//
// SQUARE_WEBHOOK_SIGNATURE_KEY を環境変数に設定すること（本番では必須・未設定時は拒否）。

export async function POST(req: Request) {
  // 生のボディを取得（署名検証に必要）
  const rawBody = await req.text();

  const hdrs = await headers();
  const receivedSig = hdrs.get('x-square-hmacsha256-signature') ?? '';
  const url = process.env.NEXT_PUBLIC_SITE_URL
    ? `${process.env.NEXT_PUBLIC_SITE_URL}/api/webhooks/square`
    : req.url;

  // 署名検証（本番で SQUARE_WEBHOOK_SIGNATURE_KEY 未設定なら fail-closed で拒否）
  const valid = await verifySquareWebhook(rawBody, receivedSig, url);
  if (!valid) {
    console.error('[Square webhook] Invalid HMAC signature — ignoring event');
    // 署名が違うものは処理しない。再送ループを避けるため 200 を返す
    return NextResponse.json({ received: true });
  }

  let event: Record<string, unknown>;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ received: true });
  }

  const eventType = event.type as string | undefined;
  const data = event.data as Record<string, unknown> | undefined;
  const supabase = createServiceClient();

  const squarePayment = (): Record<string, unknown> | undefined =>
    (data?.object as Record<string, unknown>)?.payment as Record<string, unknown> | undefined;

  switch (eventType) {
    // Square は payment.created / payment.updated を送る。成否は status で判定する。
    // （payment.completed / payment.failed というイベントは存在しない）
    case 'payment.created':
    case 'payment.updated':
    // 後方互換：もし独自送信やテストで下記が来ても拾えるようにする
    case 'payment.completed':
    case 'payment.failed': {
      const status = (squarePayment()?.status as string | undefined)?.toUpperCase();
      if (status === 'COMPLETED' || (!status && eventType === 'payment.completed')) {
        const p = squarePayment();
        // 返金したときも payment.updated（COMPLETED のまま）が届く。入金として扱わない
        if (((p?.refunded_money as { amount?: number } | undefined)?.amount ?? 0) > 0) break;
        const amount = (p?.amount_money as { amount?: number } | undefined)?.amount;
        let result;
        try {
          result = await settleSquarePayment(supabase, {
            orderId: p?.order_id as string | undefined,
            paymentId: p?.id as string | undefined,
            amount,
            escrowId: escrowIdFromNote(p?.note),
          });
        } catch (e) {
          // DBの一時的な失敗。200 を返すと再送されず入金が反映されないので、エラーで返して Square に再送してもらう
          console.error('[Square webhook] 入金の反映に失敗:', e instanceof Error ? e.message : e);
          return NextResponse.json({ error: 'temporary failure' }, { status: 500 });
        }
        if (result.kind === 'held') await notifyPaymentHeld(result.escrowId);
        if (result.kind === 'problem') {
          await alertOps('カード入金の確認が必要です', [`取引ID：${result.escrowId}`, result.reason, `Square 決済番号：${String(p?.id ?? '不明')}`], '/admin/escrow');
        }
        if (result.kind !== 'none') revalidatePath(`/escrow/${result.escrowId}`);
      }
      // 失敗・取消のときは何も消さない。決済リンクは同じ注文番号のまま支払い直せるため、
      // 番号を消すと、そのあとの入金が取引に反映されなくなる。
      // APPROVED / PENDING 等の中間状態は何もしない（後続の updated を待つ）
      break;
    }
    case 'refund.created':
    case 'refund.updated': {
      // 返金イベント：運用ログのみ（必要に応じて通知処理を追加）
      const refund = (data?.object as Record<string, unknown>)?.refund as Record<string, unknown> | undefined;
      console.log(`[Square webhook] ${eventType}: refundId=${(refund?.id as string) ?? 'unknown'} status=${(refund?.status as string) ?? 'unknown'}`);
      break;
    }
    default:
      // 未購読イベントは無視
      break;
  }

  // Square へは常に 200 を返す
  return NextResponse.json({ received: true });
}
