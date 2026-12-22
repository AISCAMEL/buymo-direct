// ステップメールの文面。「今の段階」「次にやること（1つ）」「期限・金額」「専用画面・申込状況」「困ったときの連絡先」「配信停止」を必ず入れる。
import { DEAL_LINE_URL, DEAL_STAGE_LABEL, DEAL_TEL, isContactHref, type DealView } from '@/lib/deal/core';
import type { MailStage, StepKey } from '@/lib/step-mail/core';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const yen = (n: number) => `${Math.round(n).toLocaleString('ja-JP')}円`;
const p = (t: string) => `<p style="margin:10px 0;color:#475569;font-size:14px;line-height:1.8">${t}</p>`;
const row = (k: string, v: string) => `<tr><th style="text-align:left;vertical-align:top;padding:8px 10px;border:1px solid #e2e8f0;background:#f8fafc;font-size:13px;white-space:nowrap">${k}</th><td style="padding:8px 10px;border:1px solid #e2e8f0;font-size:14px;line-height:1.7">${v}</td></tr>`;
const btn = (href: string, label: string) => `<p style="margin:20px 0"><a href="${esc(href)}" style="display:inline-block;background:#0C3A44;color:#fff;padding:13px 24px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px">${esc(label)}</a></p>`;

/** 段階 → 書き出し。2通目以降（お客様の手続きが残っているとき）は言い方を変える */
const LEAD_IN: Record<MailStage, Partial<Record<StepKey, { subject: string; text: string }>>> = {
  apply: {
    d1: { subject: '査定を早く進めるためのご案内', text: 'お車の査定をお申し込みいただき、ありがとうございます。担当者が内容を確認しています。' },
    d3: { subject: '査定のお申し込みについて', text: '先日お申し込みいただいた査定について、その後のご案内です。担当者からまだ連絡が届いていないときは、お手数ですがLINEかお電話でお知らせください。' },
  },
  quote: {
    d2: { subject: 'ご提示した査定額について', text: '先日お知らせした査定額について、ご不明な点はありませんか。金額の内訳やお引き取りの日程もご案内できます。' },
    d5: { subject: '査定額のご確認はお済みですか？', text: '先日お知らせした査定額について、ご検討の状況はいかがでしょうか。見送る場合も、ひと言お知らせいただければ以後のご連絡は控えます。' },
  },
  contract: {
    d0: { subject: 'ご契約の手続きのご案内', text: '売却のお申し込みをいただき、ありがとうございます。ご契約から引渡し・お支払いまでの進み具合は、専用画面でご確認いただけます。' },
    d2: { subject: 'ご契約の手続きが残っています', text: 'ご契約の手続きのうち、お客様にお願いしたいことが1つ残っています。' },
    d5: { subject: 'ご契約の手続きのご確認', text: 'ご契約の手続きが、まだ途中になっています。お困りのことがあれば、担当者がお手伝いします。' },
  },
  handover: {
    d0: { subject: 'お車の引渡しのご案内', text: 'ご契約の手続きが済み、お車の引渡しの段階に進みました。' },
    d2: { subject: 'お車の引渡しの準備のお願い', text: 'お車の引渡しに向けて、お客様にお願いしたいことが1つ残っています。' },
    d5: { subject: 'お車の引渡しの準備のご確認', text: 'お車の引渡しの準備が、まだ途中になっています。ご都合が変わったときは、お気軽にお知らせください。' },
    eve: { subject: '明日はお車の引渡し日です', text: '明日はお車の引渡し日です。書類と鍵をお手元にご用意ください。' },
  },
  payment: {
    d0: { subject: 'お支払いの手続きのご案内', text: 'お車をお引き渡しいただき、ありがとうございました。お支払いの段階に進みました。' },
  },
  done: {
    d0: { subject: 'お取引が完了しました（お礼）', text: 'このたびはBUYMOをご利用いただき、誠にありがとうございました。お支払いまでの手続きがすべて完了しました。' },
  },
};

/** 完了のお礼に入れる、今後の案内 */
export const DONE_NEXT = { title: 'お振り込みの金額をご確認ください', detail: '金額の違いやお気づきの点がありましたら、下の連絡先までお知らせください。お取引の内容は、専用画面でご確認いただけます。このほかに、お客様にお願いする手続きはありません。' };

export type StepLinks = { deal: string; status: string; stop: string };

export function stepMail(view: DealView, stage: MailStage, step: StepKey, o: { name: string | null; links: StepLinks }): { subject: string; html: string } {
  const lead = LEAD_IN[stage][step] ?? { subject: 'お手続きのご案内', text: 'お手続きの進み具合をお知らせします。' };
  const dues = view.dues.map((d) => `${esc(d.label)}：<b>${esc(d.text)}</b>${d.state === 'over' ? `（${esc(d.note)}）` : ''}`);
  if (stage !== 'done' && !view.dues.some((d) => d.label.startsWith('お支払い')) && view.payDueText) dues.push(`お支払い：${esc(view.payDueText)}`);
  const money = view.amounts.map((a) => `${esc(a.label)}：<b>${a.value < 0 ? '−' : ''}${yen(Math.abs(a.value))}</b>`);
  // 書類・契約・本人確認へは専用画面から進む（リンクを知らない人が手続きに入れないように）。写真・日程などの連絡は LINE へ
  const contact = isContactHref(view.action.href);
  const rows = [
    row('お車', `${esc(view.car)}${view.caseId ? `<br><span style="color:#64748b;font-size:12px">受付番号 ${esc(view.caseId)}</span>` : ''}`),
    row('今の段階', `<b>${DEAL_STAGE_LABEL[view.stage]}</b>`),
    stage === 'done' ? row('今後のご案内', `<b style="color:#0C3A44;font-size:15px">${DONE_NEXT.title}</b><br>${DONE_NEXT.detail}`) : row('次にやること', `<b style="color:#0C3A44;font-size:15px">${esc(view.action.title)}</b><br>${esc(view.action.detail)}`),
    ...(dues.length ? [row('期限', dues.join('<br>'))] : []),
    ...(money.length ? [row('金額', money.join('<br>'))] : []),
  ].join('');
  const test = view.isTest ? '【導線テスト】' : '';
  return {
    subject: `${test}【BUYMO】${lead.subject}${view.caseId ? `（受付番号 ${view.caseId}）` : ''}`,
    html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;color:#1e293b">
<div style="background:#0C3A44;color:#fff;padding:16px 20px;border-radius:8px 8px 0 0"><strong style="font-size:16px">BUYMO（バイモ）</strong></div>
<div style="border:1px solid #e2e8f0;border-top:0;padding:20px;border-radius:0 0 8px 8px"><h2 style="margin:0 0 12px;font-size:18px">${esc(lead.subject)}</h2>
${p(`${esc(o.name?.trim() || 'お客')} 様`)}${p(esc(lead.text))}
<table style="width:100%;border-collapse:collapse;margin:14px 0">${rows}</table>
${contact ? btn(DEAL_LINE_URL, view.action.cta ?? 'LINEで連絡する') + p(`<a href="${esc(o.links.deal)}" style="color:#0C3A44;font-weight:bold">専用画面で進み具合を見る</a>`) : btn(o.links.deal, '専用画面を開く')}
${p(`<a href="${esc(o.links.status)}" style="color:#0C3A44">申込状況のページ</a>からも、いつでも確認できます。`)}
<div style="margin:18px 0;padding:14px 16px;background:#f1f5f9;border-radius:10px"><p style="margin:0 0 6px;font-weight:700;color:#0C3A44;font-size:14px">困ったときは</p>
<p style="margin:0;color:#475569;font-size:13px;line-height:1.8">お電話：<b>${DEAL_TEL}</b>（24時間受付）<br>LINE：<a href="${DEAL_LINE_URL}" style="color:#0C3A44">BUYMO公式LINE</a></p></div>
<p style="margin-top:20px;font-size:12px;color:#94a3b8;line-height:1.8">※ 専用画面のリンクはご本人専用です。ほかの方に転送しないでください。<br>※ 行き違いでお手続きがお済みのときは、ご容赦ください。<br>※ このメールは送信専用です。ご返信はお電話か LINE でお願いします。<br>※ このようなご案内メールが不要な方は、<a href="${esc(o.links.stop)}" style="color:#64748b">配信を停止</a>できます。<br>運営：合同会社アイズ（福島県いわき市）</p></div></div>`,
  };
}
