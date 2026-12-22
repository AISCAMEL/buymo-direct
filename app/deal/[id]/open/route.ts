import { NextResponse } from 'next/server';
import { checkDealToken, dealCookie, isDealId, loadDealLead } from '@/lib/deal/service';

export const dynamic = 'force-dynamic';

/** メール・申込状況のリンクから専用画面を開く。鍵を Cookie に移し、アドレス欄に残さない。 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' };
  if (!isDealId(id)) return new NextResponse('Not found', { status: 404, headers });
  const token = new URL(req.url).searchParams.get('t') ?? '';
  const res = new NextResponse(null, { status: 303, headers: { ...headers, Location: `/deal/${id}` } });
  const lead = token ? await loadDealLead(id) : null;
  if (lead && checkDealToken(token, 'view', lead) === 'ok') {
    res.cookies.set(dealCookie(id), token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: `/deal/${id}`, maxAge: 60 * 60 * 24 });
  }
  return res;
}
