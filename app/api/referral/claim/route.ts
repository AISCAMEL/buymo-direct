// POST /api/referral/claim：紹介リンクから来た人がログインしていれば、紹介として記録する。
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { claimReferral } from '@/lib/referral-server';
import { REF_COOKIE } from '@/lib/referral';

export const dynamic = 'force-dynamic';

export async function POST() {
  const store = await cookies();
  const code = store.get(REF_COOKIE)?.value;
  if (!code) return NextResponse.json({ result: 'none' });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ result: 'pending' }); // ログイン後にもう一度

  const result = await claimReferral({ id: user.id, created_at: user.created_at }, code);
  const res = NextResponse.json({ result });
  // 記録できた・対象外が確定したらCookieを消す（一時的に使えないときは残す）
  if (result !== 'unavailable') res.cookies.set(REF_COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}
