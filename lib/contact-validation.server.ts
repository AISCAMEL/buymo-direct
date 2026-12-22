import 'server-only';
import { resolve4, resolve6, resolveMx } from 'node:dns/promises';
import { checkEmail, checkPhone } from '@/lib/appraisal-input';

type DnsError = NodeJS.ErrnoException;

const NO_RECORD = new Set(['ENODATA', 'ENOTFOUND']);

async function withTimeout<T>(run: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      run(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(new Error('DNS timeout'), { code: 'ETIMEOUT' })), 1500);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function hasAddressRecord(domain: string): Promise<boolean | null> {
  let noRecord = 0;
  const resolvers: Array<() => Promise<unknown[]>> = [
    () => resolveMx(domain),
    () => resolve4(domain),
    () => resolve6(domain),
  ];
  for (const resolve of resolvers) {
    try {
      const records = await withTimeout(resolve);
      if (records.length) return true;
    } catch (error) {
      const code = (error as DnsError).code;
      if (NO_RECORD.has(code ?? '')) noRecord++;
      else return null;
    }
  }
  return noRecord === 3 ? false : null;
}

/** DNS の一時障害では申込を止めず、恒久的に到達先のないドメインだけを拒否する。 */
export async function emailDomainError(value: string): Promise<string | null> {
  const checked = checkEmail(value);
  if (!checked) return 'メールアドレスの形式をご確認ください。example.com などのテスト用アドレスは使用できません。';
  const domain = checked.slice(checked.lastIndexOf('@') + 1);
  const reachable = await hasAddressRecord(domain);
  return reachable === false ? 'このメールアドレスのドメインではメールを受信できません。別のメールアドレスを入力してください。' : null;
}

export async function contactValidationErrors(input: {
  phone?: unknown;
  email?: unknown;
  requireOne?: boolean;
}): Promise<string[]> {
  const errors: string[] = [];
  const phone = String(input.phone ?? '').trim();
  const email = String(input.email ?? '').trim();
  if (phone && !checkPhone(phone)) errors.push('電話番号の桁数や数字をご確認ください。日本国内で使用中の番号を入力してください。');
  if (email) {
    const message = await emailDomainError(email);
    if (message) errors.push(message);
  }
  if (input.requireOne && !phone && !email) errors.push('電話番号またはメールアドレスを入力してください。');
  return errors;
}
