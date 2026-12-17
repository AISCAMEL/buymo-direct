// 通知（マイページ・LINE・メール）の設計。法務確認前の案。
// 外部送信はしない：送信は「送信予定（outbox）」を作るだけ（dryRun）。実送信のつなぎ込みは承認後。
// DB案：docs/setup/proposed/2026-12-17_ops_c_policy.sql の notifications / notification_prefs。

export type Channel = 'mypage' | 'line' | 'email';
export const CHANNEL_LABEL: Record<Channel, string> = { mypage: 'マイページ', line: 'LINE', email: 'メール' };

export type Audience = 'customer' | 'business' | 'operator';
export type Priority = 'must' | 'normal' | 'low';

export type EventKey =
  | 'docs_missing' | 'call_scheduled' | 'pickup_scheduled' | 'title_delayed' | 'title_done' | 'paid' | 'review_request'
  | 'screening_docs_missing' | 'screening_result' | 'fee_consent_required' | 'inquiry_received' | 'statement_ready' | 'payment_overdue'
  | 'switch_step' | 'ai_call_scheduled' | 'ai_call_summary' | 'handoff_to_staff' | 'dispute_result';

export type EventDef = { key: EventKey; audience: Audience[]; priority: Priority; title: string; body: string; channels: Channel[] };

/** 通知の一覧。金額は通知文に書かない（マイページで確認） */
export const EVENTS: EventDef[] = [
  { key: 'docs_missing', audience: ['customer'], priority: 'must', title: '足りない書類があります', body: 'マイページで不足している書類をご確認ください。', channels: ['mypage', 'line', 'email'] },
  { key: 'call_scheduled', audience: ['customer'], priority: 'normal', title: 'お電話の予定', body: '担当者からお電話する日時をマイページに載せました。', channels: ['mypage', 'line'] },
  { key: 'pickup_scheduled', audience: ['customer'], priority: 'must', title: '引取の予定', body: '引取の日時が決まりました。前日に陸送業者から電話があります。', channels: ['mypage', 'line', 'email'] },
  { key: 'title_delayed', audience: ['customer'], priority: 'must', title: '名義変更が遅れています', body: '理由と見込みをマイページに載せました。', channels: ['mypage', 'line', 'email'] },
  { key: 'title_done', audience: ['customer'], priority: 'normal', title: '名義変更が完了しました', body: 'マイページで完了をご確認いただけます。', channels: ['mypage', 'line', 'email'] },
  { key: 'paid', audience: ['customer'], priority: 'must', title: 'お振込みしました', body: '振込控えをマイページでご確認ください。', channels: ['mypage', 'line', 'email'] },
  { key: 'review_request', audience: ['customer'], priority: 'low', title: 'お取引の感想をお聞かせください（任意）', body: '書いていただいた内容は、これからご利用になる方の参考になります。', channels: ['mypage', 'email'] },
  { key: 'screening_docs_missing', audience: ['business'], priority: 'must', title: '審査に必要な書類が足りません', body: 'マイページの「審査」から不足書類をご確認ください。', channels: ['mypage', 'email', 'line'] },
  { key: 'screening_result', audience: ['business'], priority: 'must', title: '審査の結果', body: 'マイページで結果と次の手続きをご確認ください。', channels: ['mypage', 'email'] },
  { key: 'fee_consent_required', audience: ['business'], priority: 'must', title: '料金表への同意をお願いします', body: '同意の後に掲載が始まります。同意するまで料金はかかりません。', channels: ['mypage', 'email'] },
  { key: 'inquiry_received', audience: ['business'], priority: 'must', title: '新しい問い合わせ', body: 'マイページで内容を確認し、お客様へご連絡ください。', channels: ['mypage', 'line', 'email'] },
  { key: 'statement_ready', audience: ['business'], priority: 'normal', title: '今月の問い合わせの集計', body: '課金対象・対象外の内訳をマイページでご確認ください。申立ては期限内にお願いします。', channels: ['mypage', 'email'] },
  { key: 'payment_overdue', audience: ['business'], priority: 'must', title: 'お支払い期限を過ぎています', body: 'マイページの「請求」をご確認ください。ご不明点は担当者へ。', channels: ['mypage', 'email'] },
  { key: 'switch_step', audience: ['business'], priority: 'normal', title: '加盟店への切替の手続き', body: '次の手続きをマイページでご確認ください。', channels: ['mypage', 'email'] },
  { key: 'dispute_result', audience: ['business'], priority: 'normal', title: '申立ての結果', body: '問い合わせの申立ての結果をマイページに載せました。', channels: ['mypage', 'email'] },
  { key: 'ai_call_scheduled', audience: ['customer', 'business'], priority: 'normal', title: '確認のお電話の予定', body: '自動音声（AI）で確認のお電話をします。担当者との通話をご希望の場合はマイページから変更できます。', channels: ['mypage', 'line', 'email'] },
  { key: 'ai_call_summary', audience: ['customer', 'business'], priority: 'low', title: 'お電話の記録', body: 'お話の内容の記録をマイページに載せました（確定事項ではありません）。', channels: ['mypage'] },
  { key: 'handoff_to_staff', audience: ['customer', 'business', 'operator'], priority: 'must', title: '担当者から連絡します', body: 'お問い合わせの内容を担当者へ引き継ぎました。', channels: ['mypage', 'line', 'email'] },
];
export const eventDef = (k: EventKey) => EVENTS.find((e) => e.key === k)!;

export type Prefs = {
  /** LINEの連携が済んでいるか（済んでいなければ LINE には出さない） */
  lineLinked: boolean;
  emailVerified: boolean;
  /** 受け取らない通知（must は止められない） */
  muted: EventKey[];
  /** 夜間に送らない時間帯（日本時間・時） */
  quiet: { from: number; to: number };
};
export const DEFAULT_PREFS: Prefs = { lineLinked: false, emailVerified: true, muted: [], quiet: { from: 21, to: 9 } };

export type OutboxItem = {
  id: string;
  to: string;
  event: EventKey;
  channel: Channel;
  title: string;
  body: string;
  /** 送る時刻（夜間なら翌朝に回す） */
  sendAt: string;
  /** 常に true（外部送信しない）。実送信は承認後に別の処理で行う */
  dryRun: true;
  dedupeKey: string;
};

const jstHour = (d: Date) => (d.getUTCHours() + 9) % 24;
function nextMorning(d: Date, hour: number): Date {
  const j = new Date(d.getTime() + 9 * 3_600_000);
  const y = j.getUTCFullYear(), m = j.getUTCMonth(), day = j.getUTCDate();
  const addDay = j.getUTCHours() >= hour ? 1 : 0;
  return new Date(Date.UTC(y, m, day + addDay, hour - 9, 0, 0));
}
const inQuiet = (h: number, q: Prefs['quiet']) => (q.from > q.to ? h >= q.from || h < q.to : h >= q.from && h < q.to);

/** 通知の送信予定を作る（送信はしない）。マイページは常に、LINEは連携済みのみ、メールは確認済みのみ。重複（同じ dedupeKey）は作らない。 */
export function plan(o: { to: string; event: EventKey; ref: string; at: Date; prefs?: Prefs; already?: OutboxItem[] }): OutboxItem[] {
  const def = eventDef(o.event);
  const p = o.prefs ?? DEFAULT_PREFS;
  if (def.priority !== 'must' && p.muted.includes(o.event)) return [{ ...item('mypage') }];
  return def.channels
    .filter((c) => c === 'mypage' || (c === 'line' && p.lineLinked) || (c === 'email' && p.emailVerified))
    .map(item)
    .filter((x) => !(o.already ?? []).some((a) => a.dedupeKey === x.dedupeKey));

  function item(channel: Channel): OutboxItem {
    const quiet = channel !== 'mypage' && inQuiet(jstHour(o.at), p.quiet);
    const sendAt = quiet ? nextMorning(o.at, p.quiet.to) : o.at;
    const dedupeKey = `${o.to}:${o.event}:${o.ref}:${channel}`;
    return { id: dedupeKey, to: o.to, event: o.event, channel, title: def.title, body: def.body, sendAt: sendAt.toISOString(), dryRun: true, dedupeKey };
  }
}

/** 文面のチェック（お客様向けに「AI」単独・「本部」を出さない。金額を書かない） */
export function lintMessage(e: EventDef): string[] {
  const t = e.title + e.body;
  const err: string[] = [];
  if (e.audience.includes('customer') && /本部/.test(t)) err.push('お客様向けに「本部」');
  if (/AI/.test(t.replace(/自動音声（AI）/g, ''))) err.push('「AI」は「自動音声（AI）」の形だけ');
  if (/\d[\d,]*円/.test(t)) err.push('金額を書かない');
  return err;
}
