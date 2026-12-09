import { NextResponse } from 'next/server';
import { calcHaishaPrice, calcHaishaRefund, PREF_ORDER, SIDE_PREFS, type HaishaInput } from '@/lib/haisha';

// 廃車買取の「その場提示額」と還付金の概算だけを返す（保存しない）。廃車買取LPのかんたん査定用。
// 基準額（全国買取価格表の金額）と「その場提示割引」はお客様に出さないため返さない。
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const pref = String(body.pref ?? '');
  if (!PREF_ORDER.includes(pref)) return NextResponse.json({ error: '都道府県を選んでください' }, { status: 400 });
  const dispIdx = Number(body.dispIdx);
  if (!Number.isInteger(dispIdx) || dispIdx < 0 || dispIdx > 6) return NextResponse.json({ error: '車の大きさを選んでください' }, { status: 400 });

  const input: HaishaInput = {
    pref,
    side: SIDE_PREFS.includes(pref) ? (body.side === '日本海側' ? '日本海側' : '太平洋側') : undefined,
    dispIdx,
    run: body.run ? String(body.run) : undefined,
    key: body.key === 'nokey' ? 'nokey' : 'ok',
    shakenMonths: Math.max(0, Math.min(36, Number(body.shakenMonths) || 0)),
    missing: Array.isArray(body.missing) ? (body.missing as unknown[]).map(String).slice(0, 12) : [],
    owner: body.owner ? String(body.owner) : undefined,
    matsu: body.matsu === 'ichiji' ? 'ichiji' : 'eikyu',
  };
  const price = calcHaishaPrice(input);
  const refund = calcHaishaRefund(input);
  return NextResponse.json({
    outOfTable: price.outOfTable,
    blocked: price.blocked,
    warnings: price.warnings,
    offer: price.outOfTable ? null : price.offer,
    deductions: price.lines.filter((l) => !l.base && l.label !== 'その場提示割引'),
    refund,
  });
}
