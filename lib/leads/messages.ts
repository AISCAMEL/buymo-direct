// 申込の一元管理：文面（申込者向け・社内向け）。
// 申込者向けの文面には、お客様が入力した事実（customerLines）と受付番号だけを使う。
// 社内メモ（internalNotes）・流入元・管理画面のリンクは、社内向けの文面にだけ入れる。
import type { Lead, LeadInput, LeadKind } from '@/lib/leads/types';
import { STATUS_LABEL } from '@/lib/leads/types';
import { slackBold, slackPlainText } from '@/lib/slack-text';

export const LINE_URL = 'https://lin.ee/XgqhlBu';
export const TEL = '050-1721-5674';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** 申込者に見せてよい入力のスナップショット（ジョブに保存する） */
export type CustomerSnapshot = { kind: LeadKind; entry: string; name: string; customerLines: string[] };
/** 社内向けのスナップショット */
export type InternalSnapshot = CustomerSnapshot & { phone: string | null; email: string | null; summary: string; lines: string[]; internalNotes: string | null; source: string | null; photos: string[] };

export function customerSnapshot(i: LeadInput): CustomerSnapshot {
  return { kind: i.replyKind ?? i.kind, entry: i.entry, name: i.name, customerLines: i.customerLines };
}
export function internalSnapshot(i: LeadInput): InternalSnapshot {
  return { ...customerSnapshot(i), kind: i.kind, phone: i.phone ?? null, email: i.email ?? null, summary: i.summary, lines: i.lines, internalNotes: i.internalNotes ?? null, source: i.source ?? null, photos: i.photos ?? [] };
}

function layout(title: string, body: string): string {
  return `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;color:#1e293b">
<div style="background:#0C3A44;color:#fff;padding:16px 20px;border-radius:8px 8px 0 0"><strong style="font-size:16px">BUYMO（バイモ）</strong></div>
<div style="border:1px solid #e2e8f0;border-top:0;padding:20px;border-radius:0 0 8px 8px"><h2 style="margin:0 0 12px;font-size:18px">${esc(title)}</h2>${body}
<p style="margin-top:20px;font-size:12px;color:#94a3b8">※ このメールは送信専用です。ご返信・ご相談はお電話（${TEL}・24時間受付）か LINE でお願いします。<br>運営：合同会社アイズ（福島県いわき市）</p></div></div>`;
}
const p = (t: string) => `<p style="margin:8px 0;color:#475569;font-size:14px;line-height:1.7">${t}</p>`;
const lineBox = (caseId: string | null) => `<div style="margin:18px 0;padding:14px 16px;background:#ecfdf3;border:1px solid #86efac;border-radius:10px">
<p style="margin:0 0 6px;font-weight:700;color:#0C3A44">LINEでのやりとりが便利です</p>
<p style="margin:0;color:#475569;font-size:13px;line-height:1.7">BUYMO公式LINEにご登録いただくと、写真を送るだけでご案内が早く進みます。登録後、受付番号${caseId ? `（${esc(caseId)}）` : ''}かお名前をお送りください。</p>
<a href="${LINE_URL}" style="display:inline-block;margin-top:10px;padding:11px 22px;background:#06C755;border-radius:8px;color:#fff;text-decoration:none;font-weight:700">LINEで友だち追加する</a></div>`;

const NEXT: Record<LeadKind, string[]> = {
  kaitori: ['担当者が内容を確認し、1営業日以内にお電話またはメールでご連絡します。写真があると確定額をより早くご案内できます。', 'お車の状態を確認して確定額をご案内します。ご納得いただけなければ、そのままお断りいただけます（費用はかかりません）。', 'ご契約後、ご都合の良い日にお引き取りに伺います。名義変更などの手続きは当社で代行します。', '書類とお車の確認後、指定の口座にお振り込みします。'],
  haisha: ['担当者が内容を確認し、1営業日以内に引取りの日程と確定金額をご連絡します。', 'お引き取りと廃車の手続きは当社で行います（費用はかかりません）。', '手続きが済みましたら、買取金額と還付金の目安についてご案内します。'],
  contact: ['担当者が内容を確認し、通常1〜2営業日以内にご返信します。'],
};

/** 申込直後の自動返信（申込1回につき1通）。n は同じお客様からの何回目の申込か */
export function autoreplyEmail(s: CustomerSnapshot, caseId: string | null, n = 1): { subject: string; html: string } {
  const what = s.kind === 'contact' ? 'お問い合わせ' : 'お申し込み';
  const items = s.customerLines.map((l) => `<li>${esc(l)}</li>`).join('');
  const steps = NEXT[s.kind].map((t, i) => `<li style="margin:4px 0">${i + 1}. ${esc(t)}</li>`).join('');
  return {
    subject: `【BUYMO】${what}を受け付けました${caseId ? `（受付番号 ${caseId}${n > 1 ? `・${n}回目` : ''}）` : ''}`,
    html: layout(`${what}を受け付けました`, `${p(`${esc(s.name)} 様`)}${p(`この度はBUYMOに${what}いただき、ありがとうございます。以下の内容で受け付けました。`)}
${caseId ? p(`受付番号：<strong style="color:#0C3A44">${esc(caseId)}</strong>`) : ''}
${n > 1 && caseId ? p('前回のお申し込み・お問い合わせとあわせて、同じ受付番号で担当者が対応します。') : ''}
<ul style="margin:8px 0 8px 18px;padding:0;color:#475569;font-size:14px;line-height:1.7">${items}</ul>
<h3 style="margin:18px 0 6px;font-size:15px;color:#0C3A44">この後の流れ</h3><ul style="list-style:none;margin:0;padding:0;color:#475569;font-size:14px;line-height:1.7">${steps}</ul>
${lineBox(caseId)}${p(`お急ぎの場合はお電話でもどうぞ：<strong style="color:#0C3A44">${TEL}</strong>（24時間受付）`)}
${s.kind === 'contact' ? '' : p('進み具合は <a href="https://buymo.me/status">申込状況のページ</a> でも確認できます。会員登録やログインは不要です（お申し込み時のメールアドレスと、電話番号の下4桁でご確認ください）。')}`),
  };
}

/** LINE（ログイン済みの会員だけ）への受付のお知らせ */
export function autoreplyLine(s: CustomerSnapshot, caseId: string | null): string {
  const what = s.kind === 'contact' ? 'お問い合わせ' : 'お申し込み';
  return [`【BUYMO】${what}を受け付けました${caseId ? `（受付番号 ${caseId}）` : ''}`, NEXT[s.kind][0], '', '▼ 申込状況', 'https://buymo.me/status'].join('\n');
}

/** 査定額をお知らせしたあと、お返事がないときの声かけ（2日後・5日後） */
export function followupEmail(step: 'q2' | 'q5', name: string, caseId: string | null): { subject: string; html: string } {
  const second = step === 'q5';
  return {
    subject: second ? '【BUYMO】査定額のご確認はお済みですか？' : '【BUYMO】査定額について、ご不明な点はありませんか？',
    html: layout(second ? '査定額のご確認のお願い' : '査定額について', `${p(`${esc(name)} 様`)}
${p(second ? '先日お知らせした査定額について、ご検討の状況はいかがでしょうか。売却を見送る場合も、ひと言お知らせいただければ以後のご連絡は控えます。' : '先日お知らせした査定額について、ご不明な点やご相談があれば、お気軽にお問い合わせください。金額の内訳やお引き取りの日程もご案内できます。')}
${caseId ? p(`受付番号：${esc(caseId)}`) : ''}${lineBox(caseId)}${p(`お電話：<strong style="color:#0C3A44">${TEL}</strong>（24時間受付）`)}`),
  };
}

// ── 社内向け ────────────────────────────────────────────────────────

const KIND_LABEL: Record<LeadKind, string> = { kaitori: '車買取', haisha: '廃車買取', contact: 'お問い合わせ' };

export function opsEmail(s: InternalSnapshot, lead: Pick<Lead, 'case_id' | 'entries'>, adminUrl: string): { subject: string; html: string } {
  const rows = [
    ['受付番号', lead.case_id ?? '—'], ['入口', s.entry], ['氏名', s.name], ['電話', s.phone ?? '—'], ['メール', s.email ?? '（未入力）'],
    ...s.lines.map((l) => { const i = l.indexOf('：'); return i > 0 ? [l.slice(0, i), l.slice(i + 1)] : ['', l]; }),
    ['写真', s.photos.length ? s.photos.join('\n') : 'なし'], ['流入元', s.source ?? '—'], ...(s.internalNotes ? [['社内メモ', s.internalNotes]] : []),
  ];
  const repeat = lead.entries > 1 ? `（再申込・${lead.entries}回目）` : '';
  // 写真のURLもタップで開けるようにする（URL を自動でリンクにしないメールアプリがあるため）
  const cell = (k: string, v: string) => (k === '写真' ? esc(v).replace(/https?:\/\/[^\s<>"]+/g, (u) => `<a href="${u}">${u}</a>`) : esc(v));
  return {
    subject: `【BUYMO】${KIND_LABEL[s.kind]}の新規受付${repeat} ${lead.case_id ?? ''} — ${s.name}様（${s.summary}）`,
    html: `<div style="font-family:sans-serif;font-size:14px"><table style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><th style="text-align:left;padding:4px 10px;border:1px solid #e2e8f0;background:#f8fafc;white-space:nowrap">${esc(k)}</th><td style="padding:4px 10px;border:1px solid #e2e8f0;white-space:pre-wrap">${cell(k, String(v))}</td></tr>`).join('')}</table><p style="margin:20px 0"><a href="${adminUrl}" style="display:inline-block;background:#0F766E;color:#fff;padding:12px 20px;border-radius:8px;font-weight:bold;text-decoration:none">管理画面で開く</a></p></div>`,
  };
}

const mrk = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function slackNew(s: InternalSnapshot, lead: Pick<Lead, 'case_id' | 'entries'>, adminUrl: string, autoreply: string): { text: string; blocks: unknown[] } {
  const repeat = lead.entries > 1;
  const f = (k: string, v: string) => ({ type: 'mrkdwn', text: `*${k}*\n${v || '—'}` });
  const blocks: unknown[] = [
    { type: 'section', text: { type: 'mrkdwn', text: `${repeat ? ':repeat:' : ':new:'}${slackBold(repeat ? '同じお客様からの再申込' : '新規受付')}（${KIND_LABEL[s.kind]}） 受付番号 ${lead.case_id ?? '—'}` } },
    { type: 'section', fields: [f('入口', mrk(s.entry)), f('内容', mrk(s.summary)), f('氏名', mrk(s.name)), f('電話', s.phone ? `<tel:${s.phone.replace(/[^0-9+]/g, '')}|${mrk(s.phone)}>` : '—'), f('メール', s.email ? mrk(s.email) : '（未入力）'), f('写真', s.photos.length ? `${s.photos.length}枚` : 'なし')] },
  ];
  if (s.lines.length) blocks.push({ type: 'section', text: { type: 'mrkdwn', text: mrk(s.lines.join('\n')).slice(0, 2900) } });
  if (s.photos.length) blocks.push({ type: 'section', text: { type: 'mrkdwn', text: s.photos.slice(0, 10).map((u, i) => `<${u}|写真${i + 1}>`).join('　') } });
  blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: `流入元：${mrk(s.source ?? '—')}　${autoreply}　<${adminUrl}|管理画面で開く>` }] });
  if (s.internalNotes) blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: `社内メモ：${mrk(s.internalNotes).slice(0, 500)}` }] });
  // スマホの通知に出る文：記号なしで、受付番号・ジャンル・車両（内容）・氏名・電話・メールを1行ずつ（本文の項目と同じ範囲）
  const text = slackPlainText(`【${repeat ? '再申込' : '新規受付'}】${KIND_LABEL[s.kind]} 受付番号 ${lead.case_id ?? '—'}`, [
    ['ジャンル', s.entry], [s.kind === 'contact' ? '内容' : '車両', s.summary], ['氏名', s.name ? `${s.name}様` : ''],
    ['電話', s.phone], ['メール', s.email || '（未入力）'],
  ]);
  return { text, blocks };
}

export type DigestItem = { case_id: string | null; name: string | null; summary: string | null; status: string; days: number; reason: string };

export function digestText(items: DigestItem[], adminUrl: string): string {
  const lines = items.slice(0, 40).map((i) => `• ${i.reason}｜${i.case_id ?? '—'} ${i.name ?? ''}様 ${i.summary ?? ''}（${STATUS_LABEL[i.status as keyof typeof STATUS_LABEL] ?? i.status}・${i.days}日）`);
  return `:alarm_clock: 対応が止まっている申込が ${items.length} 件あります\n${lines.join('\n')}${items.length > 40 ? `\n…ほか ${items.length - 40} 件` : ''}\n対応したら管理画面で状態を進めてください（リマインドが止まります）：${adminUrl}`;
}
