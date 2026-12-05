import { NextResponse } from 'next/server';
import { makeOAuthState } from '@/lib/oauth-state';

// 戻り先は「いま開いているアドレス」に合わせる（buymo.me / buymo-direct.vercel.app のどちらでも動くように）。
// 固定のURLにすると、確認用Cookieを保存したアドレスと戻ってくるアドレスがずれてログインに失敗する。
function originOf(request: Request): string {
  const h = request.headers;
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const proto = h.get('x-forwarded-proto') ?? 'https';
  return host ? `${proto}://${host}` : new URL(request.url).origin;
}

export async function GET(request: Request) {
  const SITE_URL = originOf(request);
  const CALLBACK_URL = `${SITE_URL}/api/auth/line/callback`;
  const { searchParams } = new URL(request.url);
  const redirectTo = searchParams.get('redirect') ?? '/';

  const channelId = process.env.LINE_CHANNEL_ID;
  if (!channelId) {
    return NextResponse.redirect(`${SITE_URL}/login?error=line_not_configured`);
  }

  // 戻り先は state にも署名して入れる（LINEアプリ経由で別のブラウザに戻っても、行き先を失わない）
  const safeRedirect = redirectTo.startsWith('/') && !redirectTo.startsWith('//') ? redirectTo : '/';
  const state = makeOAuthState(safeRedirect, process.env.LINE_CHANNEL_SECRET ?? '');

  const lineUrl = new URL('https://access.line.me/oauth2/v2.1/authorize');
  lineUrl.searchParams.set('response_type', 'code');
  lineUrl.searchParams.set('client_id', channelId);
  lineUrl.searchParams.set('redirect_uri', CALLBACK_URL);
  lineUrl.searchParams.set('state', state);
  lineUrl.searchParams.set('scope', 'profile openid');

  const response = NextResponse.redirect(lineUrl.toString());
  response.cookies.set('line_oauth_state', state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 900,
    path: '/',
  });
  response.cookies.set('line_oauth_redirect', redirectTo, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 900,
    path: '/',
  });
  return response;
}
