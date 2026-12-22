import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { calcHaishaPrice, calcHaishaRefund, type HaishaInput } from '@/lib/haisha';
import { pickHaishaOffer } from '@/lib/haisha-offer';
import { cachedHaishaMarket, getValuationAiSettings, haishaOfferFromMarket } from '@/lib/valuation-ai';
import { intakeAccepted, intakeLead, liveDeps, type MailState } from '@/lib/leads/pipeline';
import { INTAKE_FAILED, maskPhone } from '@/lib/leads/types';
import { createNotification } from '@/lib/notifications';
import { checkEmail, checkPhone } from '@/lib/appraisal-input';
import { emailDomainError } from '@/lib/contact-validation.server';
import { createAttemptLimiter } from '@/lib/attempt-limit';

// 廃車買取のお申し込み（未ログインでも可）。金額はサーバー側で再計算して保存する。
const byIp = createAttemptLimiter({ max: 20, windowMs: 15 * 60_000 });
export async function POST(req: Request) {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  if (byIp.blocked(ip)) return NextResponse.json({ error: '送信の回数が多いため、しばらくおいてからお試しください。' }, { status: 429 });
  byIp.fail(ip);
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const name = String(body.name ?? '').trim();
  const phone = checkPhone(body.phone);
  const emailResult = checkEmail(body.email);
  const email = emailResult || '';
  if (!name || name.length > 100) return NextResponse.json({ error: 'お名前をご確認ください' }, { status: 400 });
  if (!phone) return NextResponse.json({ error: '電話番号の桁数や数字をご確認ください。日本国内で使用中の番号を入力してください。' }, { status: 400 });
  if (emailResult === false) {
    return NextResponse.json({ error: 'メールアドレスをご確認ください' }, { status: 400 });
  }
  if (email) {
    const emailError = await emailDomainError(email);
    if (emailError) return NextResponse.json({ error: emailError }, { status: 400 });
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
  const needs = price.blocked || price.outOfTable;
  // LPで見せた金額とそろえる：車名の相場で上乗せした額を見せていたら、保存済みの相場から同じ計算をして使う
  const shownOffer = body.shownOffer != null && Number.isFinite(Number(body.shownOffer)) ? Math.round(Number(body.shownOffer)) : null;
  let offer = price.offer;
  let offerMismatch = false;
  if (!needs) {
    let uplifted: number | null = null;
    const carName = typeof body.carName === 'string' ? body.carName.trim().slice(0, 40) : '';
    if (carName && shownOffer != null && shownOffer !== price.offer) {
      try {
        const s = await getValuationAiSettings();
        const m = s.enabled && s.haisha.enabled ? await cachedHaishaMarket({ carName, run: input.run }, s) : null;
        if (m) uplifted = haishaOfferFromMarket(price.offer, m, s.haisha);
      } catch (err) { console.error('[haisha] 相場の読み込みに失敗:', err instanceof Error ? err.message : err); }
    }
    ({ offer, mismatch: offerMismatch } = pickHaishaOffer(price.offer, uplifted, shownOffer));
  }

  let userId: string | null = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id ?? null;
  } catch {
    /* 未ログインでも可 */
  }

  const str = (v: unknown, max = 100) => { const s = String(v ?? '').trim(); return s ? s.slice(0, max) : null; };
  // お客様が書いた備考（廃車LP）。notes（査定条件の要約）と分けて受け取り、保存は同じ列にまとめる
  const remarks = str(body.remarks, 600);
  const notes = [str(body.notes, remarks ? 380 : 1000), remarks && `【お客様の備考】${remarks}`].filter(Boolean).join('\n') || null;
  const numOrNull = (v: unknown) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : null);

  let haishaId: string | null = null;
  try {
    const service = createServiceClient();
    const ins = await service.from('haisha_requests').insert({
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
      offer_price: price.outOfTable ? null : offer,
      refund_total: refund.total,
      needs_assessment: needs,
      contact_name: name,
      contact_phone: phone,
      contact_email: email || null,
      preferred_date: str(body.preferredDate, 20),
      notes,
      status: 'pending',
    }).select('id').maybeSingle();
    if (ins.error) throw new Error(ins.error.message);
    haishaId = (ins.data as { id: string } | null)?.id ?? null;
  } catch (err) {
    console.error('[haisha] DB保存に失敗:', err instanceof Error ? err.message : err);
  }

  // 受付後の動線は一元管理（lib/leads）：重複判定 → 案件ボード登録 → 自動返信（申込ごと）→ 社内通知。失敗は記録して再送
  const vehicle = `${str(body.maker, 40) ?? ''} ${str(body.model, 60) ?? ''}`.trim() || '廃車車両';
  const car = `${vehicle}${body.year ? `（${Number(body.year)}年）` : ''}`;
  const offerTxt = price.outOfTable ? '別途お見積り' : `${offer.toLocaleString('ja-JP')}円`;
  // お客様あての自動返信：別途査定（水没・火災・エンジン欠品など）では、価格表の金額を提示額として書かない（画面の表示と同じ）
  const customerOfferTxt = needs ? '別途お見積り（お車を確認してお知らせします）' : offerTxt;
  let caseId: string | null = null;
  let mail: MailState = email ? 'delayed' : 'none';
  let accepted = false;
  try {
    const r = await intakeLead({
      kind: 'haisha',
      entry: '廃車買取LP',
      name, phone, email: email || null, userId,
      summary: car,
      lines: [`車両：${car}`, `地域：${input.pref}`, `提示額：${offerTxt}`, offerMismatch ? `画面に出した金額：${shownOffer!.toLocaleString('ja-JP')}円（再計算と違うため、お客様へのご連絡の前に確認してください）` : null, `還付金（概算）：${refund.total.toLocaleString('ja-JP')}円`, needs ? '要別途査定（引取不可・水没・火災・エンジン欠品 等）' : null,
        body.preferredDate ? `希望日：${String(body.preferredDate).slice(0, 20)}` : null, remarks ? `備考（お客様）：${remarks}` : null].filter(Boolean) as string[],
      customerLines: [`お名前：${name} 様`, `お電話：${maskPhone(phone)}`, `お車：${car}`, `地域：${input.pref}`, `その場提示額（概算）：${customerOfferTxt}`, `還付金（別枠・概算）：${refund.total.toLocaleString('ja-JP')}円`, ...(remarks ? [`備考：${remarks}`] : [])],
      internalNotes: notes,
      ref: { table: 'haisha_requests', id: haishaId },
      register: true,
      source: '廃車買取LP',
      photos: [],
    }, await liveDeps());
    caseId = r.caseId;
    mail = r.mail;
    accepted = intakeAccepted(r);
  } catch (err) {
    console.error('[haisha] 受付後の動線に失敗:', err instanceof Error ? err.message : err);
  }
  // 保存も社内への通知もできなかったときは、受け付けたと見せない
  if (!haishaId && !accepted) return NextResponse.json({ error: INTAKE_FAILED }, { status: 500 });
  if (userId) {
    try {
      await createNotification(
        userId,
        'system',
        '廃車買取のお申し込みを受け付けました',
        `${vehicle} の買取申込を受け付けました。担当よりご連絡します。`,
        '/dashboard/haisha',
        { line: false },
      );
    } catch (err) {
      console.error('[haisha] 通知作成に失敗:', err instanceof Error ? err.message : err);
    }
  }

  return NextResponse.json({
    ok: true,
    offer: price.outOfTable ? null : offer,
    refund: refund.total,
    needsAssessment: needs,
    caseId, mail, member: !!userId,
  });
}
