import { submitLead } from '@/app/join/actions';
import { GENERIC_ERROR, PUBLIC_ERRORS, isSameOrigin, prepareLeadForm } from './form';

// /lp/fc の資料請求・個別相談フォームの送信先（POST のみ）。
// 既存のFC加盟店申込の受付（submitLead：dealer_leads に保存＋自動返信＋運営通知）に source=fc-lp で接続する。
// - JavaScript あり：fetch で送り、JSON（{ ok, error }）を返す。
// - JavaScript なし：通常のフォーム送信のあと /lp/fc?sent=1#apply（失敗時は ?error=1）へ戻す。
export const dynamic = 'force-dynamic';

function wantsJson(req: Request): boolean {
  return (req.headers.get('accept') || '').includes('application/json');
}

function reply(req: Request, ok: boolean, error?: string, status = 200): Response {
  if (wantsJson(req)) {
    return Response.json(ok ? { ok: true } : { ok: false, error }, {
      status,
      headers: { 'cache-control': 'no-store' },
    });
  }
  return new Response(null, {
    status: 303,
    headers: { location: ok ? '/lp/fc?sent=1#apply' : '/lp/fc?error=1#apply', 'cache-control': 'no-store' },
  });
}

export async function POST(req: Request): Promise<Response> {
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (!isSameOrigin(req.headers.get('origin'), host)) {
    return reply(req, false, '送信元を確認できませんでした。ページを開き直して、もう一度お試しください。', 403);
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return reply(req, false, '入力内容を読み取れませんでした。もう一度お試しください。', 400);
  }

  const prepared = prepareLeadForm(form);
  if (!prepared.ok) return reply(req, false, prepared.error, 400);

  try {
    const res = await submitLead(prepared.data);
    if (res.ok) return reply(req, true);
    const msg = res.error && PUBLIC_ERRORS.has(res.error) ? res.error : GENERIC_ERROR;
    if (!res.error || !PUBLIC_ERRORS.has(res.error)) console.error('[lp/fc/apply] submitLead failed', { error: res.error });
    return reply(req, false, msg, 400);
  } catch (e) {
    console.error('[lp/fc/apply] unexpected error', e);
    return reply(req, false, GENERIC_ERROR, 500);
  }
}

export function GET(): Response {
  return new Response('Method Not Allowed', { status: 405, headers: { allow: 'POST', 'cache-control': 'no-store' } });
}
