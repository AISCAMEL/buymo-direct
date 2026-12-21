import { NextResponse } from 'next/server';
import { applyFromArgs } from '@/lib/ops-core/rpc';
import { validateApply } from '@/lib/ops-core/service';
import { liveAllowed, liveCtx } from '@/lib/ops-core/live';
import { SupabaseCoreStore } from '@/lib/ops-core/supabase-store';
import { markIntakeHandled } from '@/lib/ops-core/bridge';
import { intakeLead, liveDeps, type MailState } from '@/lib/leads/pipeline';
import { maskPhone } from '@/lib/leads/types';

export const dynamic = 'force-dynamic';
const clip = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);

// おまかせ出品の申込（通常の出品とは別の受付）。
// 本番：運営データ（申込管理）に保存し、既存の受付の仕組みで自動返信・社内通知を出す。
// 本番以外（Preview など）：本番DBを共有しているため保存も送信もしない。
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (clip(b.website, 200)) return NextResponse.json({ ok: true }); // 自動投稿よけ
  const args = {
    kind: 'omakase', name: clip(b.name, 60), phone: clip(b.phone, 30), email: clip(b.email, 254), prefecture: clip(b.prefecture, 10),
    maker: clip(b.maker, 40), model: clip(b.model, 60), year: Number(b.year) || undefined, mileage_km: Number(b.mileage_km) || undefined,
    note: clip(b.note, 1000), timing: clip(b.timing, 30), wish: clip(b.wish, 1000), source: 'web',
  };
  const errors = validateApply({ kind: 'omakase', name: args.name, phone: args.phone, email: args.email, vehicle: { maker: args.maker, model: args.model, year: args.year ?? null, mileage_km: null }, detail: { timing: args.timing } });
  if (!b.agree) errors.push('個人情報の取り扱いに同意してください');
  if (errors.length) return NextResponse.json({ ok: false, errors }, { status: 400 });
  if (!liveAllowed()) return NextResponse.json({ ok: true, preview: true });

  let no: number | null = null;
  try {
    const store = new SupabaseCoreStore();
    if (await store.ready()) {
      const c = liveCtx('お客様');
      const r = await applyFromArgs(c, args);
      if (r.ok) { no = r.app.no; await markIntakeHandled(c, r.app.id); }
    }
  } catch (e) { console.error('[omakase] 申込管理への保存に失敗:', e instanceof Error ? e.message : e); }

  const car = `${args.maker} ${args.model}${args.year ? `（${args.year}年）` : ''}`;
  let caseId: string | null = null;
  let mail: MailState = args.email ? 'delayed' : 'none';
  try {
    const r = await intakeLead({
      kind: 'contact', entry: 'おまかせ出品の申込', name: args.name, phone: args.phone || null, email: args.email || null, userId: null,
      summary: `おまかせ出品：${car}`,
      lines: [`お車：${car}`, `走行距離：${args.mileage_km ? `${args.mileage_km.toLocaleString()}km` : '—'}`, `地域：${args.prefecture || '—'}`, `売りたい時期：${args.timing}`, ...(args.wish ? [`ご希望：${args.wish}`] : []), ...(args.note ? [`車の状態など：${args.note}`] : []), ...(no ? [`申込管理の番号：${no}`] : [])],
      customerLines: [`お名前：${args.name} 様`, ...(args.phone ? [`お電話：${maskPhone(args.phone)}`] : []), ...(args.email ? [`メール：${args.email}`] : []), `お車：${car}`, `売りたい時期：${args.timing}`, ...(args.wish ? [`ご希望：${args.wish}`] : [])],
      internalNotes: null, ref: { table: 'ops_applications', id: null }, register: true, source: 'おまかせ出品の申込フォーム',
    }, await liveDeps());
    caseId = r.caseId;
    mail = r.mail;
  } catch (e) { console.error('[omakase] 受付の通知に失敗:', e instanceof Error ? e.message : e); }
  return NextResponse.json({ ok: true, no, caseId, mail });
}
