import { NextResponse } from 'next/server';
import { unsubscribeByToken } from '@/lib/newsletter/server';

// メールアプリの「配信停止」ボタン（List-Unsubscribe-Post: One-Click）用。
// POST https://buymo.me/api/newsletter/unsubscribe?token=...
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get('token');
  const ok = await unsubscribeByToken(token);
  return NextResponse.json({ ok }, { status: ok ? 200 : 400 });
}
