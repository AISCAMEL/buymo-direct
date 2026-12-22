import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

const OTP_LIFETIME_MS = 10 * 60_000;
const PROOF_LIFETIME_MS = 15 * 60_000;

export const statusOtpLifetimeMs = OTP_LIFETIME_MS;
export const statusProofLifetimeMs = PROOF_LIFETIME_MS;

export function createStatusOtpCode(): string {
  return String(randomInt(100_000, 1_000_000));
}

export function statusEmailHash(email: string, secret: string): string {
  return createHmac('sha256', secret).update(`status-email:${email.trim().toLowerCase()}`).digest('hex');
}

export function statusIpHash(ip: string, secret: string): string {
  return createHmac('sha256', secret).update(`status-ip:${ip}`).digest('hex');
}

export function statusOtpHash(email: string, code: string, secret: string): string {
  return createHmac('sha256', secret).update(`status-otp:${email.trim().toLowerCase()}:${code}`).digest('hex');
}

type StatusChallenge = { email: string; codeHash: string; expiresAt: number; nonce: string };

function challengeKey(secret: string): Buffer {
  return createHash('sha256').update(`status-challenge:${secret}`).digest();
}

export function createStatusChallenge(email: string, code: string, secret: string, now = Date.now()): string {
  const challenge: StatusChallenge = {
    email: email.trim().toLowerCase(),
    codeHash: statusOtpHash(email, code, secret),
    expiresAt: now + OTP_LIFETIME_MS,
    nonce: randomBytes(16).toString('base64url'),
  };
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', challengeKey(secret), iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(challenge)), cipher.final()]);
  return [iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), ciphertext.toString('base64url')].join('.');
}

export function readStatusChallenge(token: string, secret: string, now = Date.now()): StatusChallenge | null {
  const [ivText, tagText, ciphertextText, extra] = token.split('.');
  if (!ivText || !tagText || !ciphertextText || extra) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', challengeKey(secret), Buffer.from(ivText, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(ciphertextText, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
    const challenge = JSON.parse(plaintext) as Partial<StatusChallenge>;
    if (
      typeof challenge.email !== 'string' ||
      typeof challenge.codeHash !== 'string' ||
      typeof challenge.expiresAt !== 'number' ||
      challenge.expiresAt <= now ||
      typeof challenge.nonce !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(challenge.email)
    ) return null;
    return challenge as StatusChallenge;
  } catch {
    return null;
  }
}

export function statusChallengeMatches(challenge: StatusChallenge, code: string, secret: string): boolean {
  const supplied = Buffer.from(statusOtpHash(challenge.email, code, secret), 'hex');
  const expected = Buffer.from(challenge.codeHash, 'hex');
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function signature(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(`status-proof:${payload}`).digest('base64url');
}

export function createStatusProof(email: string, secret: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({
    email: email.trim().toLowerCase(),
    expiresAt: now + PROOF_LIFETIME_MS,
  })).toString('base64url');
  return `${payload}.${signature(payload, secret)}`;
}

export function verifyStatusProof(token: string, secret: string, now = Date.now()): string | null {
  const [payload, supplied, extra] = token.split('.');
  if (!payload || !supplied || extra) return null;
  const expected = signature(payload, secret);
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const body = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { email?: unknown; expiresAt?: unknown };
    if (typeof body.email !== 'string' || typeof body.expiresAt !== 'number' || body.expiresAt <= now) return null;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) return null;
    return body.email;
  } catch {
    return null;
  }
}
