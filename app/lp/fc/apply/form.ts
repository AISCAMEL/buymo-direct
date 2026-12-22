// /lp/fc の資料請求・個別相談フォームの入力を、既存の申込受付（app/join/actions.ts submitLead）向けに整える。
// DBやメールには触れない純粋な関数だけを置く（tests/lp-fc.test.ts で確認）。

import { checkEmail, checkPhone, EMAIL_DOMAIN_ERROR, EMAIL_ERROR, PHONE_ERROR } from '@/lib/appraisal-input';

export const FC_LP_SOURCE = 'fc-lp';
export const FC_LP_WISH = 'dealer_franchise';

export const KIND_LABELS: Record<string, string> = { doc: '資料請求', consult: '個別相談' };

export const SITUATIONS = [
  '会社員などで、副業として検討している',
  '新しいビジネスとして検討している',
  '自営業・個人事業主',
  '自動車関連の仕事をしている',
  'その他',
] as const;

const LIMITS: Record<string, number> = { name: 100, company: 100, phone: 30, email: 200, area: 100, message: 2000 };

/** submitLead が返す、そのまま画面に出してよい案内文。これ以外（DBエラー等）は一般的な文面に置き換える。 */
export const PUBLIC_ERRORS = new Set([
  'お名前とメールアドレスをご入力ください。',
  '電話番号をご入力ください。',
  'プライバシーポリシーへの同意が必要です。',
  '送信の回数が多いため、しばらくおいてからお試しください。',
  PHONE_ERROR, EMAIL_ERROR, EMAIL_DOMAIN_ERROR,
]);
export const GENERIC_ERROR = '送信できませんでした。時間をおいて、もう一度お試しいただくか、お電話（050-1721-5674）でご相談ください。';

function field(src: FormData, key: string): string {
  const v = src.get(key);
  return typeof v === 'string' ? v.trim() : '';
}

export type PrepareResult = { ok: true; data: FormData } | { ok: false; error: string };

/** フォームの入力を検証し、submitLead に渡す FormData を作る。 */
export function prepareLeadForm(src: FormData): PrepareResult {
  const values: Record<string, string> = {};
  for (const k of Object.keys(LIMITS)) {
    const v = field(src, k);
    if (v.length > LIMITS[k]) return { ok: false, error: '入力が長すぎる項目があります。内容をご確認ください。' };
    values[k] = v;
  }
  if (!values.name) return { ok: false, error: 'お名前をご入力ください。' };
  if (!values.phone) return { ok: false, error: '電話番号をご入力ください。' };
  if (!checkPhone(values.phone)) return { ok: false, error: PHONE_ERROR };
  if (!values.email) return { ok: false, error: 'メールアドレスをご入力ください。' };
  if (!checkEmail(values.email)) return { ok: false, error: EMAIL_ERROR };
  if (!field(src, 'privacy_consent')) return { ok: false, error: 'プライバシーポリシーへの同意が必要です。' };

  const kind = KIND_LABELS[field(src, 'kind')] ?? KIND_LABELS.doc;
  const situationRaw = field(src, 'situation');
  const situation = (SITUATIONS as readonly string[]).includes(situationRaw) ? situationRaw : '';

  const message = [
    `お申し込みの種類: ${kind}`,
    situation ? `現在のご状況: ${situation}` : '',
    values.message ? `確認したいこと:\n${values.message}` : '',
  ].filter(Boolean).join('\n');

  const out = new FormData();
  out.set('source', FC_LP_SOURCE);
  out.set('business_type_wish', FC_LP_WISH);
  out.set('name', values.name);
  out.set('email', values.email);
  out.set('phone', values.phone);
  out.set('company', values.company);
  out.set('area', values.area);
  out.set('message', message);
  out.set('privacy_consent', '1');
  out.set('website', field(src, 'website')); // ハニーポット（submitLead 側で判定）
  return { ok: true, data: out };
}

/** 別サイトからの送信を断る（Origin があれば、リクエスト先と同じホストであること）。 */
export function isSameOrigin(origin: string | null, host: string | null): boolean {
  if (!origin) return true; // Origin を付けないブラウザ・環境は通す（ハニーポットと入力検証で守る）
  if (!host) return false;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}
