import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { sha256 } from '@/lib/contracts/integrity';
import { tokenCookie } from '@/lib/contracts/service';

export const dynamic = 'force-dynamic';

/** メールのリンクから契約書を開く。鍵を Cookie に移し、アドレス欄に残さない。 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = new URL(req.url).searchParams.get('t') ?? '';
  const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' };
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse('Not found', { status: 404, headers });
  // 相対の転送先にして、どのドメインで開いても同じ場所へ戻す
  const res = new NextResponse(null, { status: 303, headers: { ...headers, Location: `/contracts/${id}` } });
  if (/^[\w-]{43}$/.test(token)) {
    const { data } = await createServiceClient().from('e_contract_parties').select('id').eq('contract_id', id).eq('token_sha256', sha256(token)).maybeSingle();
    if (data) res.cookies.set(tokenCookie(id), token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: `/contracts/${id}`, maxAge: 60 * 60 * 24 });
  }
  return res;
}
