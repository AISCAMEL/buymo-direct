// 車買取の申込（買取LP・サイトの正式査定）の受付後の動線をまとめて行う。
//
//   1) 台帳：案件ボード（GAS の「案件」シート）に記録し、案件ID（CS-xxxx）を受け取る
//   2) Slack：#車買取 に、フォームの全項目（車種・年式・走行距離・状態・氏名・電話・メール・写真・流入元）を通知
//   3) 自動返信：申込者に受付完了＋次の流れ＋LINE誘導（lib/email.ts sendFormalAppraisalEmails）
//   4) 未対応リマインド：翌営業日の朝、未対応のままの申込を #車買取 に通知（/api/cron/kaitori-remind）
//
// 環境変数
//   SLACK_KAITORI_WEBHOOK_URL … #車買取 の Incoming Webhook。設定すると、このサイトから全項目入りの通知を送る。
//                               未設定のあいだは、従来どおり案件ボード（GAS）の「新規お問い合わせ」通知を使う（電話・ジャンルは入る）。
//   GAS_LEAD_URL               … 案件ボード（GAS）の URL（未設定なら既定のURL。'off' で送らない）
//
// 案件ボード（GAS）への送り方
// - Slack 通知をこのサイトで送るとき：type 'case'（案件シートに記録するだけ。GAS 側の Slack 通知・旧マイページ案内メールは出ない）
// - Slack 通知を GAS に任せるとき：type 'buymo_lead'（GAS が案件を作り Slack に通知）。メールアドレスは本文にだけ書く
//   （email 欄に入れると、GAS が旧サイトのマイページ登録案内メールを送ってしまうため）
import { DEFAULT_GAS_LEAD_URL } from '@/lib/gas-lead';
import { slackBold, slackPlainText } from '@/lib/slack-text';

export const LINE_URL = 'https://lin.ee/XgqhlBu';
export const TEL_DISPLAY = '050-1721-5674';

export type KaitoriLead = {
  /** 受付の種類（買取LP・正式査定 など） */
  kind: string;
  /** ジャンル（買取LP・軽自動車 など） */
  genre: string;
  maker: string;
  model: string;
  year: number;
  mileageKm: number;
  /** 車の状態（お客様が選んだ言葉） */
  condition: string;
  color?: string | null;
  repair?: string | null;
  prefecture?: string | null;
  /** かんたん査定の目安（円） */
  estimate?: { low?: number | null; high?: number | null } | null;
  needsCheck?: boolean;
  name: string;
  phone: string;
  email?: string | null;
  photos: string[];
  /** 流入元 */
  source: { channel: string; page?: string | null; landing?: string | null; referrer?: string | null; utm?: string | null };
  notes?: string | null;
  /** サイト側の受付ID（appraisal_requests.id） */
  appraisalId?: string | null;
};

const yen = (n?: number | null) => (n && Number.isFinite(n) ? `${Math.round(n).toLocaleString('ja-JP')}円` : '');
const man = (n?: number | null) => (n && Number.isFinite(n) ? `${Math.round(n / 10000).toLocaleString('ja-JP')}万円` : '');

export function carLine(l: Pick<KaitoriLead, 'maker' | 'model' | 'year' | 'mileageKm'>): string {
  return `${l.maker} ${l.model} ${l.year}年 / ${Math.round(l.mileageKm).toLocaleString('ja-JP')}km`;
}

/** UTM などの流入パラメータを URL から取り出す（utm_source=google / utm_campaign=… など） */
export function utmOf(url?: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'yclid'];
    const parts = keys.filter((k) => u.searchParams.get(k)).map((k) => `${k}=${u.searchParams.get(k)}`);
    return parts.length ? parts.join(' / ') : null;
  } catch {
    return null;
  }
}

/** 流入元を1行にする（例：kaitori.buymo.me/kei ← google.com ／ utm_source=google） */
export function sourceLine(s: KaitoriLead['source']): string {
  const host = (u?: string | null) => {
    if (!u) return '';
    try { const x = new URL(u); return `${x.host}${x.pathname === '/' ? '' : x.pathname}`; } catch { return u.slice(0, 80); }
  };
  const parts = [s.channel];
  if (s.page) parts.push(`ページ：${host(s.page)}`);
  if (s.landing && s.landing !== s.page) parts.push(`最初に開いたページ：${host(s.landing)}`);
  parts.push(`参照元：${s.referrer ? host(s.referrer) : '直接・不明'}`);
  if (s.utm) parts.push(s.utm);
  return parts.join('／');
}

/** 台帳・メモ用の全項目テキスト */
export function leadText(l: KaitoriLead, caseId?: string | null): string {
  const lines = [
    caseId ? `案件ID：${caseId}` : null,
    `受付：${l.kind}`,
    `ジャンル：${l.genre}`,
    `車種：${l.maker} ${l.model}`,
    `年式：${l.year}年`,
    `走行距離：${Math.round(l.mileageKm).toLocaleString('ja-JP')}km`,
    `状態：${l.condition}`,
    l.color ? `色：${l.color}` : null,
    l.repair ? `修復歴：${l.repair}` : null,
    l.prefecture ? `地域：${l.prefecture}` : null,
    l.estimate?.low || l.estimate?.high ? `かんたん査定の目安：${yen(l.estimate?.low)}〜${yen(l.estimate?.high)}` : null,
    l.needsCheck ? 'かんたん査定：条件により担当者が確認' : null,
    `氏名：${l.name}`,
    `電話：${l.phone}`,
    `メール：${l.email || '（未入力）'}`,
    `写真：${l.photos.length ? `${l.photos.length}枚\n${l.photos.join('\n')}` : 'なし'}`,
    `流入元：${sourceLine(l.source)}`,
    l.notes ? `備考：${l.notes}` : null,
    l.appraisalId ? `受付番号（サイト）：${l.appraisalId}` : null,
  ];
  return lines.filter(Boolean).join('\n');
}

// ── Slack ────────────────────────────────────────────────────────────

const mrk = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** #車買取 への通知（Block Kit）。全項目を入れる。 */
export function slackLeadBlocks(l: KaitoriLead, caseId: string | null, adminUrl: string, autoReplySent = false): { text: string; blocks: unknown[] } {
  const f = (label: string, value: string) => ({ type: 'mrkdwn', text: `*${label}*\n${value || '—'}` });
  const title = `:new:${slackBold('車買取の新規申込')}${caseId ? `案件ID ${caseId}` : ''}${l.needsCheck ? ' :mag: 担当者確認' : ''}`;
  const est = l.estimate?.low || l.estimate?.high ? `${man(l.estimate?.low)}〜${man(l.estimate?.high)}` : l.needsCheck ? '自動で出せず（担当者確認）' : '—';
  const blocks: unknown[] = [
    { type: 'section', text: { type: 'mrkdwn', text: title } },
    { type: 'section', fields: [
      f('ジャンル', mrk(l.genre)),
      f('車種', mrk(`${l.maker} ${l.model}`)),
      f('年式', `${l.year}年`),
      f('走行距離', `${Math.round(l.mileageKm).toLocaleString('ja-JP')}km`),
      f('状態', mrk(l.condition)),
      f('色・修復歴', mrk([l.color, l.repair ? `修復歴 ${l.repair}` : ''].filter(Boolean).join('／') || '—')),
      f('かんたん査定の目安', est),
      f('地域', mrk(l.prefecture || '—')),
    ] },
    { type: 'section', fields: [
      f('氏名', mrk(l.name)),
      f('電話', `<tel:${l.phone.replace(/[^0-9+]/g, '')}|${mrk(l.phone)}>`),
      f('メール', l.email ? `<mailto:${l.email}|${mrk(l.email)}>` : '（未入力）'),
      f('写真', l.photos.length ? `${l.photos.length}枚` : 'なし'),
    ] },
  ];
  if (l.photos.length) {
    blocks.push({ type: 'section', text: { type: 'mrkdwn', text: `*写真*\n${l.photos.slice(0, 10).map((u, i) => `<${u}|写真${i + 1}>`).join('　')}` } });
  }
  blocks.push({ type: 'section', text: { type: 'mrkdwn', text: `*流入元*\n${mrk(sourceLine(l.source))}` } });
  if (l.notes) blocks.push({ type: 'section', text: { type: 'mrkdwn', text: `*備考*\n${mrk(l.notes.slice(0, 1500))}` } });
  blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: `受付 ${new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}　<${adminUrl}|管理画面で開く>${autoReplySent ? '　申込者へ自動返信メール送信済み' : l.email ? '　自動返信メールは送れませんでした（メール設定を確認）' : '　メール未入力のため自動返信なし（電話・LINEで連絡）'}` }] });
  blocks.push({ type: 'divider' });
  // スマホの通知に出る文：記号なしで、案件ID・ジャンル・車両・氏名・電話・メールを1行ずつ（本文の項目と同じ範囲）
  const text = slackPlainText(`【車買取の新規申込】案件ID ${caseId ?? '—'}${l.needsCheck ? '（担当者確認）' : ''}`, [
    ['ジャンル', l.genre], ['車両', carLine(l)], ['氏名', `${l.name}様`], ['電話', l.phone], ['メール', l.email || '（未入力）'],
  ]);
  return { text, blocks };
}

export function slackWebhookUrl(): string | null {
  const v = process.env.SLACK_KAITORI_WEBHOOK_URL?.trim();
  if (!v) return null;
  if (/^https:\/\/hooks\.slack\.com\//.test(v)) return v;
  // 開発・テスト用：本番以外では手元の受け口（http://127.0.0.1:…）も使える
  if (process.env.NODE_ENV !== 'production' && /^http:\/\/(127\.0\.0\.1|localhost):\d+\//.test(v)) return v;
  return null;
}

export async function postSlack(payload: { text: string; blocks?: unknown[] }): Promise<{ ok: boolean; error?: string }> {
  const url = slackWebhookUrl();
  if (!url) return { ok: false, error: 'SLACK_KAITORI_WEBHOOK_URL 未設定' };
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    if (!res.ok) return { ok: false, error: `Slack ${res.status}: ${(await res.text()).slice(0, 200)}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

// ── 案件ボード（GAS） ────────────────────────────────────────────────

function gasUrl(): string | null {
  const url = process.env.GAS_LEAD_URL ?? DEFAULT_GAS_LEAD_URL;
  return url && url !== 'off' ? url : null;
}

async function postGas(body: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const url = gasUrl();
  if (!url) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'follow',
      signal: ctrl.signal,
    });
    const t = await res.text();
    try { return JSON.parse(t) as Record<string, unknown>; } catch { return { raw: t.slice(0, 200) }; }
  } catch (e) {
    console.error('[kaitori-lead] 案件ボードへの送信に失敗:', e instanceof Error ? e.message : e);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** 案件シートに記録だけする（GAS 側の Slack 通知・自動返信なし）。案件ID を返す。 */
export async function recordCase(l: KaitoriLead): Promise<string | null> {
  const r = await postGas({
    type: 'case',
    name: l.name,
    phone: l.phone,
    tel: l.phone,
    email: l.email || '',
    genre: l.genre,
    source: sourceLine(l.source).slice(0, 300),
    stage: '新規受付',
    amount: l.estimate?.high ? Math.round(l.estimate.high) : 0,
    memo: leadText(l).slice(0, 1500),
  });
  const id = r && typeof r.id === 'string' ? r.id : null;
  return id && /^[A-Z]{2,4}-\d+$/.test(id) ? id : null;
}

/** GAS に Slack 通知まで任せる（従来の「新規お問い合わせ」）。電話・ジャンルを入れ、メールは本文にだけ書く。 */
export async function forwardLeadWithGasNotice(l: KaitoriLead): Promise<string | null> {
  const r = await postGas({
    type: 'buymo_lead',
    source: sourceLine(l.source).slice(0, 300),
    // GAS の通知カードは「ジャンル・氏名・電話・メール・写真」しか出ないため、車両・メール・流入元もジャンル欄に入れる
    genre: [l.genre, carLine(l), `状態：${l.condition}`, l.email ? `メール：${l.email}` : 'メール：未入力', `流入元：${l.source.channel}${l.source.referrer ? `（${l.source.referrer.replace(/^https?:\/\//, '').slice(0, 40)}）` : ''}`].join('｜'),
    name: l.name,
    phone: l.phone,
    email: '',
    car: carLine(l),
    message: leadText(l),
    photos: [],
  });
  const id = r && typeof r.caseId === 'string' ? r.caseId : null;
  return id ?? null;
}

/**
 * 台帳への記録（Slack 通知をこのサイトで送るときだけ先に行い、案件IDを自動返信・通知に入れる）。
 * Webhook が未設定なら null（あとで announceKaitoriLead が GAS に通知ごと任せる）。
 */
export async function recordKaitoriLead(l: KaitoriLead): Promise<string | null> {
  return slackWebhookUrl() ? recordCase(l) : null;
}

/**
 * Slack への通知（ベストエフォート・失敗しても申込は止めない）。
 * - Webhook あり：このサイトから全項目入りで通知。台帳に記録できていなければ GAS（buymo_lead）にも送って案件を必ず残す。
 *   Slack 送信に失敗したときも GAS の通知を出して、取りこぼしを防ぐ。
 * - Webhook なし：GAS に通知ごと任せる（電話・ジャンル入り）。
 */
export async function announceKaitoriLead(
  l: KaitoriLead, caseId: string | null, adminUrl: string, autoReplySent: boolean,
): Promise<{ caseId: string | null; slack: 'site' | 'gas' | 'gas_fallback' }> {
  if (slackWebhookUrl()) {
    const s = await postSlack(slackLeadBlocks(l, caseId, adminUrl, autoReplySent));
    if (s.ok && caseId) return { caseId, slack: 'site' };
    if (!s.ok) console.error('[kaitori-lead] Slack 通知に失敗:', s.error);
    const gasId = await forwardLeadWithGasNotice(l);
    return { caseId: caseId ?? gasId, slack: s.ok ? 'site' : 'gas_fallback' };
  }
  return { caseId: await forwardLeadWithGasNotice(l), slack: 'gas' };
}

// ── 未対応リマインド ─────────────────────────────────────────────────

/** 日本時間の日付（YYYY-MM-DD）と曜日 */
export function jstParts(d = new Date()): { date: string; dow: number; startUtc: Date } {
  const j = new Date(d.getTime() + 9 * 3600_000);
  const date = j.toISOString().slice(0, 10);
  const startUtc = new Date(`${date}T00:00:00+09:00`);
  return { date, dow: j.getUTCDay(), startUtc };
}

/** 土日・祝日（主要なもの）を除いた営業日か */
export function isBusinessDay(d = new Date()): boolean {
  const { date, dow } = jstParts(d);
  if (dow === 0 || dow === 6) return false;
  return !JP_HOLIDAYS.has(date) && !/-(12-3[01]|01-0[1-3])$/.test(date); // 年末年始（12/30〜1/3）も休み
}

/** 祝日（2026〜2027年） */
const JP_HOLIDAYS = new Set([
  '2026-01-01', '2026-01-12', '2026-02-11', '2026-02-23', '2026-03-20', '2026-04-29', '2026-05-04', '2026-05-05', '2026-05-06',
  '2026-07-20', '2026-08-11', '2026-09-21', '2026-09-22', '2026-09-23', '2026-10-12', '2026-11-03', '2026-11-23',
  '2027-01-01', '2027-01-11', '2027-02-11', '2027-02-23', '2027-03-21', '2027-03-22', '2027-04-29', '2027-05-03', '2027-05-04', '2027-05-05',
  '2027-07-19', '2027-08-11', '2027-09-20', '2027-09-23', '2027-10-11', '2027-11-03', '2027-11-23',
]);

export type PendingRow = { id: string; created_at: string; contact_name: string | null; contact_phone: string | null; maker: string | null; model: string | null; year: number | null; source: string | null };

export function reminderBlocks(rows: PendingRow[], adminUrl: string): { text: string; blocks: unknown[] } {
  const ageDays = (iso: string) => Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000));
  const lines = rows.slice(0, 20).map((r) =>
    `• ${new Date(r.created_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} 受付（${ageDays(r.created_at)}日前）${slackBold(mrk(r.contact_name ?? '—'))}様 ${mrk(r.contact_phone ?? '')}　${mrk([r.maker, r.model, r.year ? `${r.year}年` : ''].filter(Boolean).join(' '))}${r.source === 'kaitori_lp' ? '　（買取LP）' : ''}`);
  const more = rows.length > 20 ? `\n…ほか ${rows.length - 20} 件` : '';
  return {
    text: `未対応の車買取申込が ${rows.length} 件あります`,
    blocks: [
      { type: 'section', text: { type: 'mrkdwn', text: `:alarm_clock:${slackBold(`未対応の車買取申込が ${rows.length} 件あります`)}（前の営業日までの受付で、まだ「対応中」になっていないもの）` } },
      { type: 'section', text: { type: 'mrkdwn', text: lines.join('\n') + more } },
      { type: 'context', elements: [{ type: 'mrkdwn', text: `<${adminUrl}|管理画面の査定依頼で対応する>　対応を始めたら「査定中」にするとリマインドから外れます` }] },
    ],
  };
}
