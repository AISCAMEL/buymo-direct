import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { liffChannelId, lineEmailFor, safePath } from '@/lib/line';

// LINE ミニアプリ（LIFF）の中で開いたときの自動ログイン。
// LIFF の ID トークンを LINE に確かめてもらい、サイトの「LINEでログイン」と同じ会員としてログインさせる。
// （同じプロバイダーなので LINE のユーザーIDは同じ＝同じ会員になる）

type Verified = { sub: string; name?: string; picture?: string };

async function verifyIdToken(idToken: string): Promise<Verified | null> {
  const candidates = Array.from(new Set([liffChannelId(), process.env.LINE_CHANNEL_ID].filter(Boolean) as string[]));
  for (const clientId of candidates) {
    const res = await fetch('https://api.line.me/oauth2/v2.1/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ id_token: idToken, client_id: clientId }),
    });
    if (res.ok) {
      const d = (await res.json()) as Verified;
      if (d?.sub) return d;
    }
  }
  return null;
}

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  let body: { idToken?: string; to?: string } = {};
  try { body = await request.json(); } catch { /* 空 */ }
  if (!body.idToken) return NextResponse.json({ error: 'no_token' }, { status: 400 });

  const v = await verifyIdToken(body.idToken);
  if (!v) return NextResponse.json({ error: 'invalid_token' }, { status: 401 });

  const svc = createServiceClient();
  const email = lineEmailFor(v.sub);
  const meta = { display_name: v.name ?? 'LINEユーザー', avatar_url: v.picture ?? null, provider: 'line', line_user_id: v.sub };

  // 会員を作る（すでにいれば何もしない）
  const created = await svc.auth.admin.createUser({ email, email_confirm: true, user_metadata: meta });
  if (created.error) {
    // 既存会員：LINEのユーザーIDだけ控えておく（お知らせの送り先に使う）
    const { data: link } = await svc.auth.admin.generateLink({ type: 'magiclink', email });
    const uid = link?.user?.id;
    if (uid && !(link?.user?.user_metadata as { line_user_id?: string } | undefined)?.line_user_id) {
      await svc.auth.admin.updateUserById(uid, { user_metadata: { ...(link?.user?.user_metadata ?? {}), line_user_id: v.sub } });
    }
  }

  const { data: linkData, error } = await svc.auth.admin.generateLink({ type: 'magiclink', email });
  const hashed = linkData?.properties?.hashed_token;
  if (error || !hashed) return NextResponse.json({ error: 'auth_failed' }, { status: 500 });

  const to = safePath(body.to, '/line');
  const url = `${origin}/auth/callback?token_hash=${encodeURIComponent(hashed)}&type=magiclink&redirect=${encodeURIComponent(to)}`;
  return NextResponse.json({ url });
}
