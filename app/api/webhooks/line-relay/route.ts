import { NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'node:crypto';

// オルタナティブライフ LINE Webhook 中継
// LINE からの Webhook を ProLINE と GAS の両方へ同時転送する。
// （LINE の Webhook URL は1つしか登録できないため、この中継を挟む）
//
// 環境変数（Vercel の buymo-direct プロジェクトに設定）:
//   LINE_RELAY_CHANNEL_SECRET … 中継するLINEチャネル（Messaging API）のシークレット（署名検証用）
//                               未設定なら LINE_CHANNEL_SECRET を使う（従来どおり）。
//   ※ LINEログイン（BUYMOログイン）のシークレットは LINE_LOGIN_CHANNEL_SECRET で別に持つ
//   GAS_WEBHOOK_URL      … GAS ウェブアプリの URL（/exec）
//   PROLINE_WEBHOOK_URL  … 任意。未設定時は ProLINE の Webhook URL を使う
//
// 2026-12-06: 環境変数（LINE_CHANNEL_SECRET / GAS_WEBHOOK_URL）の設定を
// 本番へ反映するための再デプロイ用コミット（動作の変更なし）
// 2026-12-06: GAS_WEBHOOK_URL（token貼り直し・保存完了）の反映のため再デプロイ
// 2026-12-07: ANTHROPIC_API_KEY（BUYMOキー新規作成・貼り替え）の反映のため再デプロイ

export const dynamic = 'force-dynamic';

const PROLINE_DEFAULT_URL = 'https://autosns.jp/webhook/wzuNdatkKq';

function isValidSignature(body: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = createHmac('sha256', secret).update(body, 'utf8').digest('base64');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

async function forward(url: string, body: string, signature: string | null): Promise<void> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(signature ? { 'x-line-signature': signature } : {}),
    },
    body,
    redirect: 'manual',
  });
  // GAS の /exec は 302 を返すため、リダイレクト先へ同じ内容を再POSTする
  if (res.status === 301 || res.status === 302 || res.status === 303 || res.status === 307 || res.status === 308) {
    const location = res.headers.get('location');
    if (location) {
      await fetch(location, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
    }
  }
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get('x-line-signature');
  const secret = (process.env.LINE_RELAY_CHANNEL_SECRET || process.env.LINE_CHANNEL_SECRET)?.trim();

  // 署名検証（シークレット未設定の間は検証せず、転送のみ行う）
  if (secret && !isValidSignature(rawBody, signature, secret)) {
    console.error('[line-relay] invalid signature — event dropped');
    return NextResponse.json({ received: true });
  }

  const prolineUrl = process.env.PROLINE_WEBHOOK_URL || PROLINE_DEFAULT_URL;
  const gasUrl = process.env.GAS_WEBHOOK_URL;

  const jobs: Promise<void>[] = [
    forward(prolineUrl, rawBody, signature).catch((e) => {
      console.error('[line-relay] forward to ProLINE failed', e);
    }),
  ];
  if (gasUrl) {
    jobs.push(
      forward(gasUrl, rawBody, signature).catch((e) => {
        console.error('[line-relay] forward to GAS failed', e);
      }),
    );
  }
  await Promise.all(jobs);

  return NextResponse.json({ received: true });
}

export async function GET() {
  return new NextResponse('line-relay ok', { status: 200 });
}
