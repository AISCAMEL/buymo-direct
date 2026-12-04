import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { calcHaishaPrice, calcHaishaRefund, type HaishaInput } from '@/lib/haisha';
import { sendHaishaRequestEmails } from '@/lib/email';
import { createNotification } from '@/lib/notifications';
import { forwardLeadToGas } from '@/lib/gas-lead';

// 廃車買取のお申し込み（未ログインでも可）。金額はサーバー側で再計算して保存する。
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const name = String(body.name ?? '').trim();
  const phone = String(body.phone ?? '').trim();
  const email = String(body.email ?? '').trim();
  if (!name || name.length > 100) return NextResponse.json({ error: 'お名前をご確認ください' }, { status: 400 });
  if (!phone || phone.length > 30) return NextResponse.json({ error: '電話番号をご確認ください' }, { status: 400 });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'メールアドレスをご確認ください' }, { status: 400 });
  }

  const dispIdx = Number(body.dispIdx);
  const weightIdx = Number(body.weightIdx);
  const input: HaishaInput = {
    pref: String(body.pref ?? ''),
    side: body.side ? String(body.side) : undefined,
    dispIdx: Number.isFinite(dispIdx) ? dispIdx : 0,
    weightIdx: Number.isFinite(weightIdx) ? weightIdx : undefined,
    mileage: body.mileage ? String(body.mileage) : undefined,
    run: body.run ? String(body.run) : undefined,
    key: body.key ? String(body.key) : undefined,
    shakenMonths: Number.isFinite(Number(body.shakenMonths)) ? Number(body.shakenMonths) : 0,
    rep: body.rep ? String(body.rep) : undefined,
    missing: Array.isArray(body.missing) ? (body.missing as unknown[]).map(String).slice(0, 12) : [],
    owner: body.owner ? String(body.owner) : undefined,
    matsu: body.matsu ? String(body.matsu) : undefined,
  };

  // サーバー側で再計算（クライアントの金額は信用しない）
  const price = calcHaishaPrice(input);
  const refund = calcHaishaRefund(input);

  let userId: string | null = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id ?? null;
  } catch {
    /* 未ログインでも可 */
  }

  const str = (v: unknown, max = 100) => { const s = String(v ?? '').trim(); return s ? s.slice(0, max) : null; };
  const numOrNull = (v: unknown) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : null);

  try {
    const service = createServiceClient();
    await service.from('haisha_requests').insert({
      user_id: userId,
      maker: str(body.maker, 40),
      model: str(body.model, 60),
      year: numOrNull(body.year),
      body: str(body.body, 30),
      color: str(body.color, 30),
      pref: str(input.pref, 20),
      side: str(input.side, 20),
      disp_idx: input.dispIdx,
      weight_idx: input.weightIdx ?? null,
      mileage: str(input.mileage, 20),
      run_state: str(input.run, 20),
      key_state: str(input.key, 20),
      shaken_months: input.shakenMonths ?? 0,
      repaired: input.rep === 'yes',
      missing: input.missing ?? [],
      owner_type: str(input.owner, 20),
      matsu_type: str(input.matsu, 20),
      base_price: price.outOfTable ? null : price.base,
      offer_price: price.outOfTable ? null : price.offer,
      refund_total: refund.total,
      needs_assessment: price.blocked || price.outOfTable,
      contact_name: name,
      contact_phone: phone,
      contact_email: email || null,
      preferred_date: str(body.preferredDate, 20),
      notes: str(body.notes, 1000),
      status: 'pending',
    });
  } catch (err) {
    console.error('[haisha] DB保存に失敗:', err instanceof Error ? err.message : err);
  }

  // 通知（ベストエフォート：失敗してもレスポンスは成功）
  const vehicle = `${str(body.maker, 40) ?? ''} ${str(body.model, 60) ?? ''}`.trim() || '廃車車両';
  try {
    await sendHaishaRequestEmails({
      applicantEmail: email || null,
      name,
      vehicle: `${vehicle}${body.year ? `（${Number(body.year)}年）` : ''}`,
      pref: input.pref,
      offer: price.outOfTable ? null : price.offer,
      refund: refund.total,
      needsAssessment: price.blocked || price.outOfTable,
    });
  } catch (err) {
    console.error('[haisha] メール送信に失敗:', err instanceof Error ? err.message : err);
  }
  // 本部の案件ボード（GAS）にも届ける（ベストエフォート）
  await forwardLeadToGas({
    source: '廃車買取の申込',
    genre: 'haisha',
    name,
    phone,
    email,
    car: `${vehicle}${body.year ? `（${Number(body.year)}年）` : ''}`,
    lines: [
      input.pref ? `地域：${input.pref}` : null,
      price.outOfTable ? '提示額：要査定' : `提示額：${price.offer.toLocaleString('ja-JP')}円`,
      body.preferredDate ? `希望日：${String(body.preferredDate).slice(0, 20)}` : null,
      body.notes ? `備考：${String(body.notes).slice(0, 500)}` : null,
    ],
  });
  if (userId) {
    try {
      await createNotification(
        userId,
        'system',
        '廃車買取のお申し込みを受け付けました',
        `${vehicle} の買取申込を受け付けました。担当よりご連絡します。`,
        '/dashboard/haisha',
      );
    } catch (err) {
      console.error('[haisha] 通知作成に失敗:', err instanceof Error ? err.message : err);
    }
  }

  return NextResponse.json({
    ok: true,
    offer: price.outOfTable ? null : price.offer,
    refund: refund.total,
    needsAssessment: price.blocked || price.outOfTable,
  });
}
