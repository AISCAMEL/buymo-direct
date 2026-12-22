import { NextResponse } from 'next/server';
import { lookupByNumber, lookupStatus } from '@/lib/case-status';
import { normPhone } from '@/lib/leads/types';
import type { StatusCase } from '@/lib/case-status';
import { createAttemptLimiter } from '@/lib/attempt-limit';

// 申込状況の照合（/status のフォームから）。次のどちらかが一致した案件だけを返す。
//   - メール＋電話番号の下4桁
//   - 受付番号＋電話番号（全桁）
export const dynamic = 'force-dynamic';

// 下4桁の総当たりよけ：続けて間違えたら、しばらく照会を止める（メール・受付番号ごと／接続元ごと）
const byTarget = createAttemptLimiter({ max: 8, windowMs: 15 * 60_000 });
const byIp = createAttemptLimiter({ max: 30, windowMs: 15 * 60_000 });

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
  const b = (await req.json().catch(() => ({}))) as { email?: string; tel?: string; no?: string };
  const headers = { 'Cache-Control': 'no-store' };
  const useNo = !!String(b.no ?? '').trim();
  const target = String((useNo ? b.no : b.email) ?? '').trim().toLowerCase().slice(0, 254);
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  if (byTarget.blocked(target) || byIp.blocked(ip)) {
    return NextResponse.json({ ok: false, error: '確認の回数が多いため、しばらく止めています。15分ほどおいてからお試しいただくか、お電話（050-1721-5674）でお問い合わせください。' }, { status: 429, headers });
  }
  const r = useNo ? await lookupByNumber(String(b.no), String(b.tel ?? '')) : await lookupStatus(String(b.email ?? ''), String(b.tel ?? ''));
  if (r.ok) { byTarget.reset(target); return NextResponse.json({ ok: true, cases: await withDealLinks(r.cases, useNo ? { phone: normPhone(String(b.tel ?? '').normalize('NFKC')) ?? undefined } : { email: String(b.email ?? '') }) }, { headers }); }
  if (r.reason === 'input') {
    return NextResponse.json({ ok: false, error: useNo ? '受付番号と、お申し込み時の電話番号（全桁）を入れてください。' : 'メールアドレスと、電話番号の下4桁を入れてください。' }, { status: 400, headers });
  }
  byTarget.fail(target); byIp.fail(ip);
  // どちらが違うかは書かない（そのメールアドレスで申込があるかどうかを、他の人に知らせないため）
  return NextResponse.json({ ok: false, error: `${useNo ? '受付番号と電話番号' : 'メールアドレスと電話番号の下4桁'}が一致するお申し込みが見つかりませんでした。お申し込み時の内容をご確認ください。` }, { status: 404, headers });
}
