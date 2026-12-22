import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { intakeLead, liveDeps, type MailState } from '@/lib/leads/pipeline';
import { maskPhone } from '@/lib/leads/types';
import { checkEmail, checkPhone, clip, EMAIL_ERROR, PHONE_ERROR } from '@/lib/appraisal-input';
import { createAttemptLimiter } from '@/lib/attempt-limit';
import { genreLabel } from '@/lib/kaitori-genres';
import { emailDomainError } from '@/lib/contact-validation.server';

// 買取LP・廃車LPのチャットで答えられなかったご質問の受付（お名前＋電話またはメール）。
// 保存先はお問い合わせと同じ表（contact_messages）。自動返信・社内通知はほかの申込と同じ一元管理を通す。
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const byIp = createAttemptLimiter({ max: 10, windowMs: 15 * 60_000 });

export async function POST(req: Request) {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  if (byIp.blocked(ip)) return NextResponse.json({ error: '送信の回数が多いため、しばらくおいてからお試しください。' }, { status: 429 });
  byIp.fail(ip);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const haisha = b.kind === 'haisha';
  const name = clip(b.name, 101) ?? '';
  const message = clip(b.message, 2000) ?? '';
  const phone = b.phone ? checkPhone(b.phone) : null;
  const emailOk = checkEmail(b.email);
  if (!name || name.length > 100) return NextResponse.json({ error: 'お名前をご確認ください。' }, { status: 400 });
  if (b.phone && !phone) return NextResponse.json({ error: PHONE_ERROR }, { status: 400 });
  if (emailOk === false) return NextResponse.json({ error: EMAIL_ERROR }, { status: 400 });
  const email = emailOk || null;
  if (email) {
    const emailError = await emailDomainError(email);
    if (emailError) return NextResponse.json({ error: emailError }, { status: 400 });
  }
  if (!phone && !email) return NextResponse.json({ error: '電話番号またはメールアドレスを入力してください。' }, { status: 400 });
  if (!message) return NextResponse.json({ error: 'ご相談の内容を入力してください。' }, { status: 400 });

  const genre = haisha ? null : genreLabel(String(b.page ?? ''));
  const entry = haisha ? '廃車買取LPのチャット' : `買取LP${genre ? `（${genre}）` : ''}のチャット`;

  let contactId: string | null = null;
  try {
    // メール欄は必須の列なので、電話だけの方は空文字で保存し、電話番号は本文に残す
    const ins = await createServiceClient().from('contact_messages').insert({
      name, email: email ?? '', category: 'buyback', user_id: null,
      message: `【${entry}】\n${phone ? `電話：${phone}\n` : ''}${message}`,
    }).select('id').maybeSingle();
    if (ins.error) throw new Error(ins.error.message);
    contactId = (ins.data as { id: string } | null)?.id ?? null;
  } catch (e) { console.error('[lp-chat] DB保存に失敗:', e instanceof Error ? e.message : e); }

  let caseId: string | null = null;
  let mail: MailState = email ? 'delayed' : 'none';
  let accepted = false;
  try {
    const r = await intakeLead({
      kind: haisha ? 'haisha' : 'kaitori', replyKind: 'contact', entry, name, phone, email, userId: null,
      summary: `チャットの相談：${message.replace(/\s+/g, ' ').slice(0, 60)}`,
      lines: [`相談内容：${message}`],
      customerLines: [`お名前：${name} 様`, ...(phone ? [`お電話：${maskPhone(phone)}`] : []), `ご相談の内容：${message.slice(0, 1000)}`],
      ref: { table: 'contact_messages', id: contactId }, register: true, source: entry,
    }, await liveDeps());
    caseId = r.caseId; mail = r.mail; accepted = true;
  } catch (e) { console.error('[lp-chat] 受付後の動線に失敗:', e instanceof Error ? e.message : e); }
  // 保存も通知もできなかったときは、受け付けたことにしない
  if (!contactId && !accepted) return NextResponse.json({ error: '送信できませんでした。' }, { status: 500 });
  return NextResponse.json({ ok: true, caseId, mail });
}
