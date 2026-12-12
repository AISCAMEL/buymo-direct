import { NextResponse } from 'next/server';
import { lookupStatus } from '@/lib/case-status';

// 申込状況の照合（/status のフォームから）。メール＋携帯番号の下4桁が一致した案件だけを返す。
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { email?: string; tel?: string };
  const r = await lookupStatus(String(b.email ?? ''), String(b.tel ?? ''));
  if (r.ok) return NextResponse.json(r, { headers: { 'Cache-Control': 'no-store' } });
  const msg = {
    input: 'メールアドレスと、携帯電話番号の下4桁を入れてください。',
    badpw: '携帯電話番号の下4桁が一致しません。お申し込み時の番号をご確認ください。',
    not_found: 'このメールアドレスのお申し込みが見つかりませんでした。お申し込み時のメールアドレスをご確認ください。',
  }[r.reason];
  return NextResponse.json({ ok: false, error: msg }, { status: r.reason === 'input' ? 400 : 404, headers: { 'Cache-Control': 'no-store' } });
}
