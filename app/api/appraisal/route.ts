import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { sendFormalAppraisalEmails } from '@/lib/email';
import { announceKaitoriLead, recordKaitoriLead, utmOf, type KaitoriLead } from '@/lib/kaitori-lead';
import { createNotification } from '@/lib/notifications';
import { genreLabel } from '@/lib/kaitori-genres';

// 正式査定の申込（未ログインでも可）。AI査定の車両情報・概算額を引き継いで受け付ける。
export async function POST(req: Request) {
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

  const maker = String(body.maker ?? '').trim();
  const model = String(body.model ?? '').trim();
  const year = Number(body.year);
  const mileageKm = Number(body.mileageKm);
  const name = String(body.name ?? '').trim();
  const phone = String(body.phone ?? '').trim();
  const prefecture = String(body.prefecture ?? '').trim();
  const email = String(body.email ?? '').trim();

  if (!maker || !Number.isFinite(year) || !Number.isFinite(mileageKm)) {
    return NextResponse.json({ error: '車両情報を確認してください' }, { status: 400 });
  }
  if (!name || name.length > 100) return NextResponse.json({ error: 'お名前をご確認ください' }, { status: 400 });
  if (!phone || phone.length > 30) return NextResponse.json({ error: '電話番号をご確認ください' }, { status: 400 });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'メールアドレスをご確認ください' }, { status: 400 });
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
  // 写真配列を検証（{url, caption} のみ・最大20枚）
  const photos = Array.isArray(body.photos)
    ? body.photos
        .filter((p) => p && typeof p.url === 'string' && p.url.startsWith('http'))
        .slice(0, 20)
        .map((p) => ({ url: String(p.url), caption: p.caption ? String(p.caption).slice(0, 40) : null }))
    : [];

  // 買取LP（kaitori.buymo.me）からのお申し込みか
  const fromLp = body.source === 'kaitori_lp';
  const valuationId = typeof body.valuationId === 'string' && /^[0-9a-f-]{36}$/i.test(body.valuationId) ? body.valuationId : null;
  const needsCheck = !!body.needsCheck;
  // ジャンル別ページ（kaitori.buymo.me/kei など）からなら、そのジャンル名
  const lpGenre = fromLp ? genreLabel(body.lpPage) : null;
  const num = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : null);
  // DB保存（service role・ベストエフォート）
  let appraisalId: string | null = null;
  try {
    const service = createServiceClient();
    const row: Record<string, unknown> = {
      user_id: userId,
      maker,
      model: model || '(未指定)',
      year,
      mileage_km: mileageKm,
      prefecture: prefecture || '(未指定)',
      condition: String(body.condition ?? 'good'),
      notes: (String(body.notes ?? '').trim() || null),
      contact_name: name,
      contact_phone: phone,
      contact_email: email || null,
      preferred_contact: String(body.preferredContact ?? '').trim() || null,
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
      diagnosis: body.diagnosis && typeof body.diagnosis === 'object' ? body.diagnosis : {},
      sell_timing: str(body.sellTiming, 20),
      photos,
      source: fromLp ? 'kaitori_lp' : 'valuation',
      status: 'pending',
    };
    // 初回AIの販売相場（本部プライシングの比較用）。列が未作成なら外して保存し直す。
    const retail = { ai_retail_low: num(body.retailLow), ai_retail_high: num(body.retailHigh) };
    const link = valuationId ? { valuation_id: valuationId } : {};
    let res = await service.from('appraisal_requests').insert({ ...row, ...retail, ...link }).select('id').maybeSingle();
    if (res.error && /ai_retail|valuation_id/.test(res.error.message)) {
      res = await service.from('appraisal_requests').insert(row).select('id').maybeSingle();
    }
    if (res.error) throw new Error(res.error.message);
    appraisalId = (res.data as { id: string } | null)?.id ?? null;
  } catch (err) {
    console.error('[appraisal] DB保存に失敗:', err instanceof Error ? err.message : err);
  }

  // 受付後の動線（台帳 → 自動返信 → Slack）。どれもベストエフォートで、失敗しても申込は受け付ける
  const COND: Record<string, string> = { excellent: 'とても良い', good: '良い', fair: '傷・へこみあり' };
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
    condition: str(body.conditionLabel, 40) ?? COND[String(body.condition ?? 'good')] ?? String(body.condition ?? '—'),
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
    notes: str(body.notes, 1500),
    appraisalId,
  };
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://buymo.me').replace(/\/$/, '');
  const adminUrl = `${site}/admin/appraisals`;

  // 1) 台帳（案件ボード）に記録して案件IDを受け取る
  let caseId = await recordKaitoriLead(lead);

  // 2) 自動返信（受付完了＋次の流れ＋LINE誘導）と運営への通知メール
  let autoReplySent = false;
  try {
    const r = await sendFormalAppraisalEmails({
      name,
      email: email || undefined,
      phone,
      vehicle: `${maker} ${model} ${year}年 / ${mileageKm.toLocaleString('ja-JP')}km`,
      aiLow: Number.isFinite(Number(body.aiLow)) ? Number(body.aiLow) : undefined,
      aiHigh: Number.isFinite(Number(body.aiHigh)) ? Number(body.aiHigh) : undefined,
      channel: fromLp ? 'kaitori_lp' : undefined,
      needsCheck,
      lpGenre: lpGenre ?? undefined,
      caseId: caseId ?? undefined,
    });
    autoReplySent = r.customerSent;
  } catch (err) {
    console.error('[appraisal] メール送信に失敗:', err instanceof Error ? err.message : err);
  }

  // 3) Slack #車買取 に全項目入りで通知（Webhook 未設定なら案件ボードの通知）
  try {
    const a = await announceKaitoriLead(lead, caseId, adminUrl, autoReplySent);
    caseId = a.caseId;
  } catch (err) {
    console.error('[appraisal] Slack 通知に失敗:', err instanceof Error ? err.message : err);
  }

  // 会員には受付のお知らせ（マイページ・LINE）
  if (userId && appraisalId) {
    try {
      await createNotification(
        userId,
        'system',
        '査定のお申し込みを受け付けました',
        `${maker} ${model}の情報と写真をもとに、担当者が金額を見直してご提示します。結果はLINE・マイページ・メールでお知らせします。`,
        '/dashboard/appraisal',
      );
    } catch { /* 通知失敗は無視 */ }
  }

  return NextResponse.json({ ok: true, caseId });
}
