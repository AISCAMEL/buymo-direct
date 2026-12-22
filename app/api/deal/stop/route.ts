/**
 * 配信停止。
 * - POST /api/deal/stop?id=…&t=… … メールソフトの「配信停止」ボタン（List-Unsubscribe-Post）と、確認画面のボタンから
 * - GET … 確認画面へ移すだけ（リンクの自動チェックで勝手に止まらないように、GET では止めない）
 */
import { NextResponse } from 'next/server';
import { SupabaseStore } from '@/lib/leads/store';
import { checkDealToken, isDealId } from '@/lib/deal/service';
import { setOptout } from '@/lib/step-mail/optout';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' };
const params = (req: Request) => { const u = new URL(req.url).searchParams; return { id: u.get('id') ?? '', t: u.get('t') ?? '' }; };

export async function GET(req: Request) {
  const { id, t } = params(req);
  if (!isDealId(id)) return new NextResponse('Not found', { status: 404, headers });
  return new NextResponse(null, { status: 303, headers: { ...headers, Location: `/mail-stop/${id}?t=${encodeURIComponent(t)}` } });
}

export async function POST(req: Request) {
  const { id, t } = params(req);
  const store = new SupabaseStore();
  const lead = isDealId(id) ? await store.getLead(id) : null;
  if (!lead || checkDealToken(t, 'stop', lead) !== 'ok') return new NextResponse('Not found', { status: 404, headers });
  if (process.env.VERCEL_ENV === 'preview') return NextResponse.json({ ok: false }, { status: 403, headers });
  const ok = await setOptout(id, true, 'customer', { store, now: () => new Date() });
  const form = (req.headers.get('content-type') ?? '').includes('form') && (await req.text().catch(() => '')).includes('from=page');
  if (form) return new NextResponse(null, { status: 303, headers: { ...headers, Location: `/mail-stop/${id}?t=${encodeURIComponent(t)}&r=${ok ? 'ok' : 'ng'}` } });
  return NextResponse.json({ ok }, { status: ok ? 200 : 503, headers });
}
