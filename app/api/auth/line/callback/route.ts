import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { readOAuthState } from '@/lib/oauth-state';
import { isAllowedReturnOrigin } from '@/lib/line-login';

// 戻り先は「いま開いているアドレス」に合わせる（buymo.me / buymo-direct.vercel.app のどちらでも動くように）。
// 固定のURLにすると、確認用Cookieを保存したアドレスと戻ってくるアドレスがずれてログインに失敗する。
function originOf(request: Request): string {
  const h = request.headers;
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const proto = h.get('x-forwarded-proto') ?? 'https';
  return host ? `${proto}://${host}` : new URL(request.url).origin;
}

function getCookie(cookieHeader: string | null, name: string): string | undefined {
  return cookieHeader
    ?.split(';')
    .map((c) => c.trim().split('='))
    .find(([k]) => k === name)?.[1];
}

export async function GET(request: Request) {
  const SITE_URL = originOf(request);
  const CALLBACK_URL = `${SITE_URL}/api/auth/line/callback`;
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const cookieHeader = request.headers.get('cookie');

  const storedState = getCookie(cookieHeader, 'line_oauth_state');
  // Cookie が残っていればそれと照合。LINEアプリ経由で別のブラウザに戻ってCookieが無いときは、state の署名で確かめる。
  const signed = readOAuthState(state, process.env.LINE_CHANNEL_SECRET ?? '');
  const cookieRedirect = getCookie(cookieHeader, 'line_oauth_redirect');
  let redirectTo = signed?.redirect ?? '/';
  if (!signed && cookieRedirect) { try { redirectTo = decodeURIComponent(cookieRedirect); } catch { redirectTo = cookieRedirect; } }
  if (!redirectTo.startsWith('/') || redirectTo.startsWith('//')) redirectTo = '/';
  // プレビュー環境から中継してきたときは、ログインの仕上げ（セッションの作成）をそのプレビューで行う
  const backTo = signed?.returnOrigin && isAllowedReturnOrigin(signed.returnOrigin) ? signed.returnOrigin : SITE_URL;
  // エラーでログイン画面に戻すときも、行き先を引き継ぐ（もう一度押せば目的の画面へ）
  const fail = (code: string) => `${backTo}/login?error=${code}&redirect=${encodeURIComponent(redirectTo)}`;

  const clearCookies = (res: NextResponse) => {
    res.cookies.set('line_oauth_state', '', { maxAge: 0, path: '/' });
    res.cookies.set('line_oauth_redirect', '', { maxAge: 0, path: '/' });
    return res;
  };

  const stateOk = !!state && ((!!storedState && state === storedState) || !!signed);
  if (!code || !stateOk) {
    return clearCookies(NextResponse.redirect(fail('line_state')));
  }

  const channelId = process.env.LINE_CHANNEL_ID;
  const channelSecret = process.env.LINE_CHANNEL_SECRET;
  if (!channelId || !channelSecret) {
    return clearCookies(NextResponse.redirect(fail('line_config')));
  }

  // 認可コードをアクセストークンに交換
  const tokenRes = await fetch('https://api.line.me/oauth2/v2.1/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: CALLBACK_URL,
      client_id: channelId,
      client_secret: channelSecret,
    }),
  });

  if (!tokenRes.ok) {
    return clearCookies(NextResponse.redirect(fail('line_token')));
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    return clearCookies(NextResponse.redirect(fail('line_token')));
  }

  // LINEプロフィール取得
  const profileRes = await fetch('https://api.line.me/v2/profile', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });

  if (!profileRes.ok) {
    return clearCookies(NextResponse.redirect(fail('line_profile')));
  }

  const profile = (await profileRes.json()) as {
    userId: string;
    displayName: string;
    pictureUrl?: string;
  };

  // LINE user ID から決定論的なメールアドレスを生成（プロバイダーIDとして使用）
  const email = `line_${profile.userId}@line.noreply.buymo.me`;

  const service = createServiceClient();

  // ユーザーを作成（既存なら無視）
  await service.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: {
      display_name: profile.displayName,
      avatar_url: profile.pictureUrl ?? null,
      provider: 'line',
    },
  });

  // マジックリンクを生成し、token_hash をサーバー側の /auth/callback で検証する。
  // （action_link を直接ブラウザで開くと PKCE/implicit の不一致でセッション化に失敗するため）
  const { data: linkData, error: linkError } = await service.auth.admin.generateLink({
    type: 'magiclink',
    email,
  });

  const hashedToken = linkData?.properties?.hashed_token;
  if (linkError || !hashedToken) {
    return clearCookies(NextResponse.redirect(fail('line_auth')));
  }

  const verifyUrl = `${backTo}/auth/callback?token_hash=${encodeURIComponent(hashedToken)}&type=magiclink&redirect=${encodeURIComponent(redirectTo)}`;
  return clearCookies(NextResponse.redirect(verifyUrl));
}
