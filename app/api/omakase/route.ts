import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { looseNumber } from '@/lib/appraisal-input';
import { applyFromArgs } from '@/lib/ops-core/rpc';
import { validateApply } from '@/lib/ops-core/service';
import { liveAllowed, liveCtx } from '@/lib/ops-core/live';
import { SupabaseCoreStore } from '@/lib/ops-core/supabase-store';
import { intakeAccepted, intakeLead, liveDeps, type MailState } from '@/lib/leads/pipeline';
import { INTAKE_FAILED, maskPhone } from '@/lib/leads/types';
import { createNotification } from '@/lib/notifications';
import { contactValidationErrors } from '@/lib/contact-validation.server';
import { createAttemptLimiter } from '@/lib/attempt-limit';

export const dynamic = 'force-dynamic';
const byIp = createAttemptLimiter({ max: 20, windowMs: 15 * 60_000 });
const clip = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);

// おまかせ出品の申込（通常の出品とは別の受付）。
// 本番：運営データ（申込管理）に保存し、既存の受付の仕組みで自動返信・社内通知を出す。
// 本番以外（Preview など）：本番DBを共有しているため保存も送信もしない。
export async function POST(req: Request) {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  if (byIp.blocked(ip)) return NextResponse.json({ ok: false, errors: ['送信の回数が多いため、しばらくおいてからお試しください。'] }, { status: 429 });
  byIp.fail(ip);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (clip(b.website, 200)) return NextResponse.json({ ok: true }); // 自動投稿よけ
  const year = looseNumber(b.year);
  const mileage = looseNumber(b.mileage_km);
  const args = {
    kind: 'omakase', name: clip(b.name, 60), phone: clip(b.phone, 30), email: clip(b.email, 254), prefecture: clip(b.prefecture, 10),
    maker: clip(b.maker, 40), model: clip(b.model, 60), year: year || undefined, mileage_km: mileage || undefined,
    note: clip(b.note, 1000), timing: clip(b.timing, 30), wish: clip(b.wish, 1000), source: 'web',
  };
  const errors = validateApply({ kind: 'omakase', name: args.name, phone: args.phone, email: args.email, vehicle: { maker: args.maker, model: args.model, year: args.year ?? null, mileage_km: null }, detail: { timing: args.timing } });
  // validateApply と同じ指摘は重ねて出さない（ここではドメインの実在だけが新しく分かる）
  for (const m of await contactValidationErrors({ phone: args.phone, email: args.email })) if (!errors.includes(m)) errors.push(m);
  // 読めない数字を黙って捨てない
  if (Number.isNaN(year)) errors.push('年式は西暦の数字で入力してください（例：2018）');
  if (Number.isNaN(mileage) || (mileage ?? 0) > 2_000_000) errors.push('走行距離は数字で入力してください（例：62000）');
  if (!b.agree) errors.push('個人情報の取り扱いに同意してください');
  if (errors.length) return NextResponse.json({ ok: false, errors }, { status: 400 });
  if (!liveAllowed()) return NextResponse.json({ ok: true, preview: true });

  let userId: string | null = null;
  try {
    const { data } = await (await createClient()).auth.getUser();
    userId = data.user?.id ?? null;
  } catch {
    /* 未ログインでも申し込み可能 */
  }

  let no: number | null = null;
  let appId: string | null = null;
  try {
    const store = new SupabaseCoreStore();
    if (await store.ready()) {
      // 受付の自動返信・社内通知は下の intakeLead が送る（二重に送らない）
      const c = { ...liveCtx('お客様'), intakeHandled: true, reuseRecent: true };
      const r = await applyFromArgs(c, { ...args, user_id: userId ?? undefined });
      if (r.ok) { no = r.app.no; appId = r.app.id; }
    }
  } catch (e) { console.error('[omakase] 申込管理への保存に失敗:', e instanceof Error ? e.message : e); }

  const car = `${args.maker} ${args.model}${args.year ? `（${args.year}年）` : ''}`;
  let caseId: string | null = null;
  let mail: MailState = args.email ? 'delayed' : 'none';
  let accepted = false;
  try {
    const r = await intakeLead({
      kind: 'contact', entry: 'おまかせ出品の申込', name: args.name, phone: args.phone || null, email: args.email || null, userId,
      summary: `おまかせ出品：${car}`,
      lines: [`お車：${car}`, `走行距離：${args.mileage_km ? `${args.mileage_km.toLocaleString()}km` : '—'}`, `地域：${args.prefecture || '—'}`, `売りたい時期：${args.timing}`, ...(args.wish ? [`ご希望：${args.wish}`] : []), ...(args.note ? [`車の状態など：${args.note}`] : []), ...(no ? [`申込管理の番号：${no}`] : [])],
      customerLines: [`お名前：${args.name} 様`, ...(args.phone ? [`お電話：${maskPhone(args.phone)}`] : []), ...(args.email ? [`メール：${args.email}`] : []), `お車：${car}`, `売りたい時期：${args.timing}`, ...(args.wish ? [`ご希望：${args.wish}`] : [])],
      internalNotes: null, ref: { table: 'ops_applications', id: appId }, register: true, source: 'おまかせ出品の申込フォーム',
    }, await liveDeps());
    caseId = r.caseId;
    mail = r.mail;
    accepted = intakeAccepted(r);
  } catch (e) { console.error('[omakase] 受付の通知に失敗:', e instanceof Error ? e.message : e); }
  // 保存も社内への通知もできなかったときは、受け付けたと見せない
  if (!appId && !accepted) return NextResponse.json({ ok: false, errors: [INTAKE_FAILED] }, { status: 500 });
  if (userId) {
    try {
      await createNotification(userId, 'system', 'おまかせ出品のお申し込みを受け付けました', 'お申し込みを受け付けました。担当者から出品の進め方をご案内します。', '/dashboard/omakase', { line: false });
    } catch (e) {
      console.error('[omakase] 会員通知の作成に失敗:', e instanceof Error ? e.message : e);
    }
  }
  return NextResponse.json({ ok: true, no, caseId, mail, linked: !!userId });
}
