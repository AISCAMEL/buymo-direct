// お客様の申込状況（/status）。旧会員ページ（member.html）と同じ照合で、進み具合を返す。
//
// 照合：メールアドレス＋携帯番号の下4桁（旧会員ページと同じ）
//   - 案件ボード（GAS）：authcheck（メール＋下4桁）→ mycase（そのメールの案件）
//   - サイトの査定受付（Supabase appraisal_requests）：メールが一致し、電話番号の下4桁が一致するもの
// どちらかで照合できれば、そのお客様の案件だけを返す（電話番号・メモなどの内部情報は返さない）。
import { createServiceClient } from '@/lib/supabase/service';
import { DEFAULT_GAS_LEAD_URL } from '@/lib/gas-lead';
import { validRange } from '@/lib/appraisal-display';

/** 案件ボードのステージ（お客様向けの表示順） */
export const STAGES = ['新規受付', '査定中', '査定額提示', '商談中', '契約', '入金待ち', '完了'] as const;

export const STAGE_TEXT: Record<string, string> = {
  新規受付: 'お申し込みを受け付けました。担当者が内容を確認しています。',
  査定中: '担当者がお車の査定をしています。査定額は、メールとLINEでお知らせします。',
  査定額提示: '査定額をお知らせしました。ご検討のうえ、お返事をお願いします。',
  商談中: '売却の条件をご相談しています。',
  契約: 'ご契約いただきました。必要書類のご準備と、お引き取りの日程調整を進めます。',
  入金待ち: 'お車と書類を確認しました。3営業日以内にお振り込みします。',
  完了: 'お取引が完了しました。ありがとうございました。',
  見送り: '今回は見送りとなりました。またいつでもご相談ください。',
};

export type StatusCase = {
  kind: 'board' | 'site';
  id: string;
  date: string;
  stage: string;
  /** 0〜6（STAGES の位置）。見送りは -1 */
  step: number;
  title: string;
  amount?: number | null;
  range?: { low: number; high: number } | null;
};

export function last4(v: unknown): string {
  return String(v ?? '').replace(/[^0-9０-９]/g, '').replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0)).slice(-4);
}

export function stepOf(stage: string): number {
  if (stage === '見送り') return -1;
  const i = (STAGES as readonly string[]).indexOf(stage);
  return i >= 0 ? i : 0;
}

const SITE_STAGE: Record<string, string> = { pending: '新規受付', in_review: '査定中', completed: '査定額提示', won: '契約', lost: '見送り', closed: '完了' };

function parseJsonp(t: string): unknown {
  const s = t.trim();
  const m = s.match(/^[A-Za-z_$][\w$]*\(([\s\S]*)\)\s*;?$/);
  try { return JSON.parse(m ? m[1] : s); } catch { return null; }
}

async function gasGet(params: Record<string, string>): Promise<unknown> {
  const base = process.env.GAS_LEAD_URL ?? DEFAULT_GAS_LEAD_URL;
  if (!base || base === 'off') return null;
  const url = `${base}?${new URLSearchParams({ ...params, callback: 'cb' })}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const r = await fetch(url, { redirect: 'follow', signal: ctrl.signal, cache: 'no-store' });
    return parseJsonp(await r.text());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

type GasCase = { id?: string; date?: string; stage?: string; amount?: number | string; genre?: string; car?: { maker?: string; model?: string; year?: string | number } | null; decision?: string };

export function boardCase(c: GasCase): StatusCase | null {
  if (!c?.id) return null;
  const stage = String(c.stage || '新規受付');
  const car = c.car ? [c.car.maker, c.car.model, c.car.year ? `${c.car.year}年` : ''].filter(Boolean).join(' ') : '';
  const amount = Number(c.amount) > 0 && stepOf(stage) >= 2 ? Number(c.amount) : null;
  return { kind: 'board', id: String(c.id), date: String(c.date ?? ''), stage, step: stepOf(stage), title: car || (c.genre ? String(c.genre).split('｜')[0] : '車買取のお申し込み'), amount };
}

type SiteRow = { id: string; created_at: string; status: string; maker: string; model: string; year: number; contact_phone: string | null; price_low?: number | null; price_high?: number | null };

export function siteCase(r: SiteRow): StatusCase {
  // 査定完了でも金額が無い・0円・下限と上限が逆なら、金額を出さず「査定中」のまま見せる（「査定額をお知らせしました」と金額なしが食い違わないように）
  const range = ['completed', 'won', 'closed'].includes(r.status) ? validRange(r.price_low, r.price_high) : null;
  const stage = r.status === 'completed' && !range ? '査定中' : SITE_STAGE[r.status] ?? '新規受付';
  return {
    kind: 'site', id: r.id.slice(0, 8).toUpperCase(), date: r.created_at.slice(0, 10).replace(/-/g, '/'), stage, step: stepOf(stage),
    title: [r.maker, r.model && r.model !== '(未指定)' ? r.model : '', r.year ? `${r.year}年` : ''].filter(Boolean).join(' '), range,
  };
}

export type LookupResult = { ok: true; cases: StatusCase[] } | { ok: false; reason: 'input' | 'not_found' | 'badpw' };

/** 受付一覧の記録（refs）から、同じ申込の「案件ボードの案件」と「サイトの査定」を1件にまとめる */
export function mergeCases(board: StatusCase[], site: { appraisalId: string; c: StatusCase }[], refs: { table: string; id: string | null }[][]): StatusCase[] {
  const usedBoard = new Set<string>();
  const mergedSite = new Map<string, StatusCase>();
  for (const group of refs) {
    const b = board.filter((x) => group.some((r) => r.table === 'board' && r.id === x.id));
    const s = site.filter((x) => group.some((r) => r.table === 'appraisal_requests' && r.id === x.appraisalId));
    // 1件ずつ対応しているときだけまとめる（車が複数ある申込は、どちらの進み具合か分からないので両方出す）
    if (b.length !== 1 || s.length !== 1 || usedBoard.has(b[0].id) || mergedSite.has(s[0].appraisalId)) continue;
    const [bc, sc] = [b[0], s[0].c];
    const lead = sc.step < 0 ? sc : bc.step < 0 ? bc : bc.step > sc.step ? bc : sc; // 進んでいるほうを見せる
    usedBoard.add(bc.id);
    mergedSite.set(s[0].appraisalId, { ...sc, kind: 'board', id: bc.id, stage: lead.stage, step: lead.step, range: sc.range, amount: sc.range ? null : bc.amount ?? null });
  }
  return [...board.filter((x) => !usedBoard.has(x.id)), ...site.map((x) => mergedSite.get(x.appraisalId) ?? x.c)];
}

/** メール＋電話番号の下4桁で、そのお客様の案件を探す */
export async function lookupStatus(emailRaw: string, telRaw: string): Promise<LookupResult> {
  const email = String(emailRaw ?? '').trim().toLowerCase();
  const pin = last4(telRaw);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || pin.length !== 4) return { ok: false, reason: 'input' };

  // サイトの査定受付（メール一致＋電話下4桁一致）
  let site: { appraisalId: string; c: StatusCase }[] = [];
  try {
    const { data } = await createServiceClient()
      .from('appraisal_requests')
      .select('id, created_at, status, maker, model, year, contact_phone, price_low, price_high')
      .ilike('contact_email', email)
      .order('created_at', { ascending: false })
      .limit(20);
    site = ((data ?? []) as SiteRow[]).filter((r) => last4(r.contact_phone) === pin).map((r) => ({ appraisalId: r.id, c: siteCase(r) }));
  } catch { /* 表が読めないときは案件ボードだけ */ }

  // 案件ボード（GAS）：authcheck で照合してから mycase
  let board: StatusCase[] = [];
  let boardReason: string | null = null;
  const auth = (await gasGet({ action: 'authcheck', email, pw: pin })) as { ok?: boolean; reason?: string; nophone?: boolean; test?: boolean } | null;
  // 電話未登録で照合できない案件（nophone）は、サイト側で電話が一致したときだけ見せる
  const boardOk = !!auth?.ok && !auth.test && (!auth.nophone || site.length > 0);
  if (boardOk) {
    const list = (await gasGet({ action: 'mycase', email })) as GasCase[] | null;
    board = (Array.isArray(list) ? list : []).map(boardCase).filter((x): x is StatusCase => !!x);
  } else {
    boardReason = auth?.reason ?? null;
  }

  let refs: { table: string; id: string | null }[][] = [];
  if (board.length && site.length) {
    try {
      const { data } = await createServiceClient().from('inquiries').select('refs').eq('email_norm', email).order('created_at', { ascending: false }).limit(50);
      refs = ((data ?? []) as { refs: { table: string; id: string | null }[] }[]).map((x) => x.refs ?? []);
    } catch { /* 突き合わせできないときは、そのまま両方出す */ }
  }
  const cases = mergeCases(board, site, refs);
  if (cases.length) return { ok: true, cases };
  return { ok: false, reason: boardReason === 'badpw' || boardReason === 'need_pw' ? 'badpw' : 'not_found' };
}

/** ログイン中の会員の、サイトで受け付けた査定（メールが本物なら案件ボードは照合フォームから） */
export async function statusForUser(userId: string): Promise<StatusCase[]> {
  try {
    const { data } = await createServiceClient()
      .from('appraisal_requests')
      .select('id, created_at, status, maker, model, year, contact_phone, price_low, price_high')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20);
    return ((data ?? []) as SiteRow[]).map(siteCase);
  } catch {
    return [];
  }
}
