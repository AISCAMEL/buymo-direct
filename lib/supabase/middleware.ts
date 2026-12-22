import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

type CookieToSet = { name: string; value: string; options: CookieOptions };

/** Refreshes the Supabase auth session on every request and guards private routes. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // 認証必須のパス
  const protectedPaths = ['/sell', '/dashboard', '/messages', '/escrow', '/admin', '/loan', '/dealer'];
  // 未ログインでも利用できる例外（前方一致）：正式査定の詳細入力など
  const publicExceptions = ['/sell/appraisal', '/sell/omakase'];
  // 未ログインでも利用できる例外（完全一致）：サービス紹介ページ（/escrow は取引ページ /escrow/[id] と区別）
  // /sell は未ログインなら出品方法の説明を出す（入力フォームはログイン後。査定からの引き継ぎは本人確認が要るのでログインへ）
  const exactPublic = request.nextUrl.searchParams.has('fromAppraisal') ? ['/escrow'] : ['/escrow', '/sell'];
  const path = request.nextUrl.pathname;
  // 完全一致またはサブパスのみ保護（例：'/dealer' が公開の '/dealers' に誤一致しないように）
  const needsAuth =
    protectedPaths.some((p) => path === p || path.startsWith(p + '/')) &&
    !publicExceptions.some((p) => path.startsWith(p)) &&
    !exactPublic.includes(path);

  if (!user && needsAuth) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    // 引き継いだ内容（/sell?maker=… など）をログイン後も残すため、クエリごと戻り先に入れる
    url.search = '';
    url.searchParams.set('redirect', request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  return response;
}
