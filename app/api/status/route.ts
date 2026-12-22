import { after, NextResponse } from 'next/server';
import { attachVerifiedEmailToUser, lookupVerifiedEmail } from '@/lib/case-status';
import { checkEmail } from '@/lib/appraisal-input';
import { emailLayout, sendEmail } from '@/lib/email';
import { createClient } from '@/lib/supabase/server';
import {
  createStatusChallenge,
  createStatusOtpCode,
  createStatusProof,
  readStatusChallenge,
  statusChallengeMatches,
  statusEmailHash,
  verifyStatusProof,
} from '@/lib/status-otp';
import type { StatusCase } from '@/lib/case-status';
import { createAttemptLimiter } from '@/lib/attempt-limit';

export const dynamic = 'force-dynamic';

const GENERIC_REQUEST = '該当するお申し込みがある場合、確認コードをメールでお送りします。';
const GENERIC_CODE_ERROR = '確認コードが正しくないか、有効期限が切れています。コードをご確認のうえ、再度お試しください。';
const byRequestIp = createAttemptLimiter({ max: 10, windowMs: 15 * 60_000 });
const byRequestEmail = createAttemptLimiter({ max: 3, windowMs: 15 * 60_000 });
const byResendEmail = createAttemptLimiter({ max: 1, windowMs: 60_000 });
const byVerifyIp = createAttemptLimiter({ max: 20, windowMs: 15 * 60_000 });
const byVerifyEmail = createAttemptLimiter({ max: 8, windowMs: 15 * 60_000 });
const byChallenge = createAttemptLimiter({ max: 5, windowMs: 10 * 60_000 });
const byLookupIp = createAttemptLimiter({ max: 30, windowMs: 15 * 60_000 });

function requestIp(req: Request): string {
  return (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
}

function secret(): string | null {
  return process.env.SUPABASE_SERVICE_ROLE_KEY ?? null;
}

function limitedResponse() {
  return NextResponse.json(
    { ok: false, error: '確認の回数が多いため、しばらく止めています。時間をおいてからお試しください。' },
    { status: 429, headers: { 'Cache-Control': 'no-store' } },
  );
}

/** 契約・引渡し・支払いの専用画面のリンクを付ける（本人の案件と確かめられたものだけ。案件の内部番号は返さない） */
async function withDealLinks(cases: StatusCase[], proof: { email?: string; phone?: string }): Promise<StatusCase[]> {
  return Promise.all(cases.map(async ({ leadId, ...c }) => {
    if (!leadId) return c;
    try {
      const { dealLinkAfterLookup } = await import('@/lib/deal/service');
      const dealUrl = await dealLinkAfterLookup(leadId, proof);
      return dealUrl ? { ...c, dealUrl } : c;
    } catch { return c; } // リンクが作れなくても、申込状況は見せる
  }));
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const headers = { 'Cache-Control': 'no-store' };
  const ip = requestIp(req);

  if (body.action === 'request-code') {
    const email = checkEmail(body.email);
    if (typeof email !== 'string') {
      return NextResponse.json({ ok: false, error: 'メールアドレスの形式をご確認ください。' }, { status: 400, headers });
    }
    const key = secret();
    if (!key) {
      console.error('[status] OTP is unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured');
      return NextResponse.json({ ok: true, message: GENERIC_REQUEST }, { headers });
    }
    const emailHash = statusEmailHash(email, key);
    if (byRequestIp.blocked(ip)) return limitedResponse();
    byRequestIp.fail(ip);
    if (byRequestEmail.blocked(emailHash)) return NextResponse.json({ ok: true, message: GENERIC_REQUEST }, { headers });
    if (byResendEmail.blocked(emailHash)) return NextResponse.json({ ok: true, message: GENERIC_REQUEST }, { headers });
    byRequestEmail.fail(emailHash);
    byResendEmail.fail(emailHash);

    const code = createStatusOtpCode();
    const challenge = createStatusChallenge(email, code, key);
    try {
      const cases = await lookupVerifiedEmail(email);
      if (cases.length) {
        after(async () => {
          const sent = await sendEmail({
            to: email,
            subject: '【BUYMO】申込状況の確認コード',
            html: emailLayout(
              '申込状況の確認コード',
              `<p>申込状況の確認コードは次の6桁です。</p><p style="font-size:28px;font-weight:bold;letter-spacing:8px">${code}</p><p>コードの有効期限は10分です。心当たりがない場合は、このメールを破棄してください。</p>`,
            ),
          });
          if (!sent.ok) console.error('[status] OTP email delivery failed:', sent.error ?? 'email not configured');
        });
      }
    } catch (error) {
      console.error('[status] OTP request failed:', error instanceof Error ? error.message : error);
    }
    // Both existing and non-existing addresses receive an identically shaped response.
    return NextResponse.json({ ok: true, message: GENERIC_REQUEST, challenge }, { headers });
  }

  if (body.action === 'verify-code') {
    const token = typeof body.challenge === 'string' ? body.challenge : '';
    const code = typeof body.code === 'string' ? body.code.normalize('NFKC').trim() : '';
    const key = secret();
    const challenge = key ? readStatusChallenge(token, key) : null;
    if (!challenge || !/^\d{6}$/.test(code)) {
      if (byVerifyIp.blocked(ip)) return limitedResponse();
      byVerifyIp.fail(ip);
      return NextResponse.json({ ok: false, error: GENERIC_CODE_ERROR }, { status: 400, headers });
    }
    const emailHash = statusEmailHash(challenge.email, key!);
    if (byVerifyIp.blocked(ip) || byVerifyEmail.blocked(emailHash) || byChallenge.blocked(challenge.nonce)) return limitedResponse();
    byVerifyIp.fail(ip);
    byVerifyEmail.fail(emailHash);

    if (!statusChallengeMatches(challenge, code, key!)) {
      byChallenge.fail(challenge.nonce);
      return NextResponse.json({ ok: false, error: GENERIC_CODE_ERROR }, { status: 400, headers });
    }
    // Mark the nonce as spent. Repeated verification attempts cannot mint more proofs.
    for (let attempt = 0; attempt < 5; attempt++) byChallenge.fail(challenge.nonce);
    byVerifyEmail.reset(emailHash);
    const proof = createStatusProof(challenge.email, key!);
    try {
      const { data: { user } } = await (await createClient()).auth.getUser();
      if (user?.id && user.email?.trim().toLowerCase() === challenge.email) {
        await attachVerifiedEmailToUser(user.id, challenge.email);
      }
    } catch (error) {
      console.error('[status] verified email account link failed:', error instanceof Error ? error.message : error);
    }
    return NextResponse.json({ ok: true, proof }, { headers });
  }

  if (body.action === 'lookup') {
    if (byLookupIp.blocked(ip)) return limitedResponse();
    byLookupIp.fail(ip);
    const key = secret();
    const email = key && typeof body.proof === 'string' ? verifyStatusProof(body.proof, key) : null;
    if (!email) {
      return NextResponse.json({ ok: false, error: '確認期限が切れました。もう一度メール確認を行ってください。' }, { status: 401, headers });
    }
    try {
      const cases = await lookupVerifiedEmail(email);
      return NextResponse.json({ ok: true, cases: await withDealLinks(cases, { email }) }, { headers });
    } catch (error) {
      console.error('[status] verified lookup failed:', error instanceof Error ? error.message : error);
      return NextResponse.json({ ok: false, error: '申込状況を確認できませんでした。時間をおいて再度お試しください。' }, { status: 503, headers });
    }
  }

  // Deliberately reject old email+phone-suffix and receipt+phone lookup requests.
  return NextResponse.json(
    { ok: false, error: '照会方法が変更されました。申込時のメールアドレスで確認コードを受け取ってください。' },
    { status: 400, headers },
  );
}
