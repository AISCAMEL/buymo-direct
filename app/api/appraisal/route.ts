import { NextResponse, after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { carLine, leadText, sourceLine, utmOf, type KaitoriLead } from '@/lib/kaitori-lead';
import { intakeAccepted, intakeLead, liveDeps, type MailState } from '@/lib/leads/pipeline';
import { INTAKE_FAILED, maskPhone } from '@/lib/leads/types';
import { createNotification } from '@/lib/notifications';
import { genreLabel } from '@/lib/kaitori-genres';
import { findResent } from '@/lib/appraisal-dedupe';
import { CONDITION_LABEL, checkDiagnosis, checkEmail, checkPhone, checkPhotos, checkVehicle, clip, isUuid, EMAIL_ERROR, PHONE_ERROR } from '@/lib/appraisal-input';
import { lpMileageLabel, notifyCarmel } from '@/lib/carmel-buyback';
import { emailDomainError } from '@/lib/contact-validation.server';
import { createAttemptLimiter } from '@/lib/attempt-limit';

// 受付後の送信（案件ボード・通知・カーメル連携）を after まで含めて終えられるように
export const maxDuration = 60;
const byIp = createAttemptLimiter({ max: 20, windowMs: 15 * 60_000 });

// 正式査定の申込（未ログインでも可）。AI査定の車両情報・概算額を引き継いで受け付ける。
export async function POST(req: Request) {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  if (byIp.blocked(ip)) return NextResponse.json({ error: '送信の回数が多いため、しばらくおいてからお試しください。' }, { status: 429 });
  byIp.fail(ip);
  const body = (await req.json().catch(() => ({}))) as {
    maker?: string;
    model?: string;
    year?: number;
    mileageKm?: number;
    condition?: string;
    prefecture?: string;
    name?: string;
    phone?: string;
    email?: string;
    preferredContact?: string;
    notes?: string;
    /** お客様が書いた備考（買取LP）。notes（査定条件の要約）と分けて受け取り、保存は同じ列にまとめる */
    remarks?: string;
    aiLow?: number;
    aiHigh?: number;
    retailLow?: number;
    retailHigh?: number;
    source?: string;
    valuationId?: string;
    needsCheck?: boolean;
    /** 買取LPのジャンル別ページ（kei など） */
    lpPage?: string;
    // 詳細情報
    grade?: string;
    typeCode?: string;
    vin?: string;
    transmission?: string;
    fuel?: string;
    bodyType?: string;
    color?: string;
    shakenUntil?: string;
    repairDetail?: string;
    equipment?: string;
    oneOwner?: boolean;
    hasRecords?: boolean;
    nonSmoking?: boolean;
    diagnosis?: Record<string, string>;
    sellTiming?: string;
    photos?: { url?: string; caption?: string }[];
    /** 買取LP：お客様が選んだ「状態」「修復歴」の言葉 */
    conditionLabel?: string;
    repairLabel?: string;
    /** 流入元（買取LP）：申込したページ・最初に開いたページ・参照元 */
    pageUrl?: string;
    landingUrl?: string;
    referrer?: string;
  };

  // 入力の検証（範囲・長さ・形式。lib/appraisal-input.ts）
  const v = checkVehicle(body);
  if (!v.ok) return NextResponse.json({ error: `車両情報：${v.error}` }, { status: 400 });
  const { maker, year, mileageKm, condition } = v.value;
  const model = v.value.model ?? '';
  const name = String(body.name ?? '').trim();
  const phone = checkPhone(body.phone);
  const prefecture = clip(body.prefecture, 10) ?? '';
  const emailOk = checkEmail(body.email);

  if (!name || name.length > 100) return NextResponse.json({ error: 'お名前をご確認ください' }, { status: 400 });
  if (!phone) return NextResponse.json({ error: PHONE_ERROR }, { status: 400 });
  if (emailOk === false) return NextResponse.json({ error: EMAIL_ERROR }, { status: 400 });
  const email = emailOk ?? '';
  if (email) {
    const emailError = await emailDomainError(email);
    if (emailError) return NextResponse.json({ error: emailError }, { status: 400 });
  }

  // ログイン中ならユーザー紐付け
  let userId: string | null = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id ?? null;
  } catch {
    /* 未ログインでも可 */
  }

  const str = (v: unknown, max = 500) => {
    const s = String(v ?? '').trim();
    return s ? s.slice(0, max) : null;
  };
  // 写真：自社の保存先（/api/appraisal/upload）の URL だけ・最大20枚
  const photos = checkPhotos(body.photos);

  // 買取LP（kaitori.buymo.me）からのお申し込みか
  const fromLp = body.source === 'kaitori_lp';
  const valuationId = isUuid(body.valuationId) ? body.valuationId : null;
  const needsCheck = !!body.needsCheck;
  // ジャンル別ページ（kaitori.buymo.me/kei など）からなら、そのジャンル名
  const lpGenre = fromLp ? genreLabel(body.lpPage) : null;
  const remarks = str(body.remarks, 1000);
  const notes = [str(body.notes, remarks ? 450 : 1500), remarks && `【お客様の備考】${remarks}`].filter(Boolean).join('\n') || null;
  const num = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : null);
  // DB保存（service role・ベストエフォート）
  let appraisalId: string | null = null;
  let resent = false; // 同じ内容の送り直し（保存・お知らせは1回だけ）
  try {
    const service = createServiceClient();
    const row: Record<string, unknown> = {
      user_id: userId,
      maker,
      model: model || '(未指定)',
      year,
      mileage_km: mileageKm,
      prefecture: prefecture || '(未指定)',
      condition,
      notes,
      contact_name: name,
      contact_phone: phone,
      contact_email: email || null,
      preferred_contact: str(body.preferredContact, 40),
      ai_price_low: Number.isFinite(Number(body.aiLow)) ? Number(body.aiLow) : null,
      ai_price_high: Number.isFinite(Number(body.aiHigh)) ? Number(body.aiHigh) : null,
      // 詳細情報
      grade: str(body.grade, 60),
      type_code: str(body.typeCode, 40),
      vin: str(body.vin, 40),
      transmission: str(body.transmission, 20),
      fuel: str(body.fuel, 20),
      body_type: str(body.bodyType, 20),
      color: str(body.color, 40),
      shaken_until: str(body.shakenUntil, 20),
      repair_detail: str(body.repairDetail, 1000),
      equipment: str(body.equipment, 2000),
      one_owner: !!body.oneOwner,
      has_records: !!body.hasRecords,
      non_smoking: !!body.nonSmoking,
      // 買取LP：お客様が選んだ言葉（走行距離の幅・状態・修復歴・ジャンル）も残す（カーメルの買取査定に連携）
      diagnosis: {
        ...checkDiagnosis(body.diagnosis),
        ...(fromLp ? Object.fromEntries(Object.entries({
          lp_mileage: lpMileageLabel(mileageKm), lp_condition: str(body.conditionLabel, 40), lp_repair: str(body.repairLabel, 40), lp_page: lpGenre,
        }).filter(([, v]) => v)) : {}),
      },
      sell_timing: str(body.sellTiming, 20),
      photos,
      source: fromLp ? 'kaitori_lp' : 'valuation',
      status: 'pending',
    };
    // 初回AIの販売相場（本部プライシングの比較用）。列が未作成なら外して保存し直す。
    const retail = { ai_retail_low: num(body.retailLow), ai_retail_high: num(body.retailHigh) };
    const link = valuationId ? { valuation_id: valuationId } : {};
    appraisalId = await findResent(service, row);
    resent = !!appraisalId;
    if (!resent) {
      let res = await service.from('appraisal_requests').insert({ ...row, ...retail, ...link }).select('id').maybeSingle();
      if (res.error && /ai_retail|valuation_id/.test(res.error.message)) {
        res = await service.from('appraisal_requests').insert(row).select('id').maybeSingle();
      }
      if (res.error) throw new Error(res.error.message);
      appraisalId = (res.data as { id: string } | null)?.id ?? null;
    }
  } catch (err) {
    console.error('[appraisal] DB保存に失敗:', err instanceof Error ? err.message : err);
  }

  const url = (v: unknown) => { const t = String(v ?? '').trim(); return /^https?:\/\//.test(t) ? t.slice(0, 500) : null; };
  const pageUrl = url(body.pageUrl);
  const landingUrl = url(body.landingUrl);
  const lead: KaitoriLead = {
    kind: fromLp ? '買取LPの申込' : '正式査定の申込',
    genre: fromLp ? `車買取（買取LP${lpGenre ? `・${lpGenre}` : ''}）` : '車買取（正式査定）',
    maker,
    model: model || '(未指定)',
    year,
    mileageKm,
    condition: str(body.conditionLabel, 40) ?? CONDITION_LABEL[condition],
    color: str(body.color, 40),
    repair: str(body.repairLabel, 40) ?? (body.repairDetail ? String(body.repairDetail).slice(0, 60) : null),
    prefecture: prefecture || null,
    estimate: { low: num(body.aiLow), high: num(body.aiHigh) },
    needsCheck,
    name,
    phone,
    email: email || null,
    photos: photos.map((p) => p.url),
    source: {
      channel: fromLp ? `買取LP${lpGenre ? `（${lpGenre}）` : ''}` : 'サイトの正式査定',
      page: pageUrl,
      landing: landingUrl,
      referrer: url(body.referrer),
      utm: utmOf(landingUrl) ?? utmOf(pageUrl),
    },
    notes,
    appraisalId,
  };
  // 受付後の動線は一元管理（lib/leads）に任せる：重複判定 → 案件ボード登録 → 自動返信（申込ごと）→ 社内通知。
  // 送信の失敗は記録して再送する（申込そのものは必ず受け付ける）。
  const vehicle = carLine(lead);
  const est = lead.estimate?.low && lead.estimate?.high
    ? `かんたん査定の目安：${lead.estimate.low.toLocaleString('ja-JP')}円〜${lead.estimate.high.toLocaleString('ja-JP')}円（お車の確認後に確定します）`
    : needsCheck ? 'かんたん査定：条件により、お車を確認して確定額をご案内します' : null;
  let caseId: string | null = null;
  let mail: MailState = email ? 'delayed' : 'none';
  let accepted = false;
  try {
    const r = await intakeLead({
      kind: 'kaitori',
      entry: fromLp ? `買取LP${lpGenre ? `（${lpGenre}）` : ''}` : 'サイトの正式査定',
      name, phone, email: email || null, userId,
      summary: vehicle,
      lines: leadText(lead).split('\n').filter((l) => !/^(氏名|電話|メール|流入元|備考|写真)：/.test(l)).concat(remarks ? [`備考（お客様）：${remarks}`] : []),
      customerLines: [`お名前：${name} 様`, `お電話：${maskPhone(phone)}`, ...(email ? [`メール：${email}`] : []), `お車：${vehicle}`, `状態：${lead.condition}`, ...(est ? [est] : []), `写真：${photos.length ? `${photos.length}枚` : 'なし'}`, ...(remarks ? [`備考：${remarks}`] : [])],
      internalNotes: lead.notes ?? null,
      ref: { table: 'appraisal_requests', id: appraisalId },
      register: true,
      source: sourceLine(lead.source),
      photos: lead.photos,
    }, await liveDeps());
    caseId = r.caseId;
    mail = r.mail;
    accepted = intakeAccepted(r);
  } catch (err) {
    console.error('[appraisal] 受付後の動線に失敗:', err instanceof Error ? err.message : err);
  }

  // 保存も社内への通知もできなかったときは、受け付けたと見せない
  if (!appraisalId && !accepted) return NextResponse.json({ error: INTAKE_FAILED }, { status: 500 });

  // 運営データ（申込管理）にも記録する（本番だけ・表が用意されているときだけ・失敗しても受付は止めない）
  try {
    const { recordAppraisal } = await import('@/lib/ops-core/bridge');
    await recordAppraisal({ name, phone, email: email || null, prefecture: lead.prefecture ?? null, maker, model, year, mileageKm, note: lead.notes ?? null, source: fromLp ? 'kaitori_lp' : 'appraisal' });
  } catch (err) {
    console.error('[appraisal] 申込管理への記録に失敗:', err instanceof Error ? err.message : err);
  }

  // 会員にはマイページのお知らせ（LINE は一元管理の自動返信で送る）
  if (userId && appraisalId && !resent) {
    try {
      await createNotification(
        userId,
        'system',
        '査定のお申し込みを受け付けました',
        `${maker} ${model}の${photos.length ? '情報と写真' : '情報'}をもとに、担当者が金額を見直してご提示します。結果はLINE・マイページ・メールでお知らせします。`,
        '/dashboard/appraisal',
        { line: false },
      );
    } catch { /* 通知失敗は無視 */ }
  }

  // カーメルシステム（本部「買取査定」）へ連携：レスポンスの後に送る（失敗してもお客様の申込は完了。ログに残し再送する）
  if (appraisalId && !resent) {
    const id = appraisalId;
    after(async () => { try { await notifyCarmel(id); } catch (e) { console.error('[carmel] 連携に失敗:', e instanceof Error ? e.message : e); } });
  }

  return NextResponse.json({ ok: true, caseId, mail, member: !!userId });
}
