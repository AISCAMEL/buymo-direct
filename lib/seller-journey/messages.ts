// お客様・社内へのお知らせの文面。お客様向けには社内メモ・電話番号・管理画面のリンクを入れない。
import type { ListingTerms, OfferSnapshot, Stage, Choice } from '@/lib/seller-journey/core';

const yen = (n: number) => `${Math.round(n).toLocaleString('ja-JP')}円`;
export const jstDate = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3_600_000);
  return `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日`;
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export type Msg = { title: string; text: string };

const footer = '\n\nご不明な点は、050-1721-5674（24時間受付）または担当直通 080-6318-3532 までお電話ください。\nBUYMO';

export function offerMessage(car: string, o: OfferSnapshot, link: string): Msg {
  return {
    title: `【BUYMO】${car}の査定結果（3つの金額）`,
    text: [
      `${car}の査定結果をお知らせします。`,
      '',
      `■ 今すぐ買取：${yen(o.buyPrice)}`,
      `■ BUYMO DIRECT で出品する場合`,
      `　出品価格：${yen(o.listPrice)}`,
      `　売れたときの手元残額（見込み）：${yen(o.netIfSold)}（今すぐ買取との差額 ${o.diffVsBuy >= 0 ? '+' : ''}${yen(o.diffVsBuy)}）`,
      `■ 買取保証額：${yen(o.guaranteePrice)}（出品から${o.listingDays}日で売れなかったときに、この金額で買い取ります）`,
      '',
      `この金額の有効期限：${jstDate(o.validUntil)}まで`,
      `出品期間（保証の対象期間）：出品開始から${o.listingDays}日／売れなかった後、保証を使うか決める期限：出品期限から${o.claimDays}日`,
      '',
      'まずは一度、出品にチャレンジしてみませんか。売れなくても買取保証があります。',
      '「チャレンジする」「今すぐ買取」「相談したい」「見送る」は、マイページからお選びください。',
      link,
      '',
      '※手元残額は見込みです。保証には条件があります（マイページに記載）。',
    ].join('\n') + footer,
  };
}

const CHOICE_TEXT: Record<Choice, string> = {
  challenge: '「チャレンジする（出品）」を受け付けました。出品に使う写真をそろえます。足りない写真はマイページのチェックリストでご確認ください。',
  buy_now: '「今すぐ買取」を受け付けました。担当者から、引き取りの日程と書類についてご連絡します。',
  consult: '「相談したい」を受け付けました。担当者からご連絡します。',
  decline: '「見送る」を受け付けました。またいつでもご相談ください。',
};

export function choiceMessage(car: string, choice: Choice, link: string): Msg {
  return { title: '【BUYMO】ご選択を受け付けました', text: `${car}について、${CHOICE_TEXT[choice]}\n${link}${footer}` };
}

export function termsMessage(car: string, t: ListingTerms & { version: number }, link: string, relisting: boolean): Msg {
  return {
    title: `【BUYMO】${car}の出品条件のご確認${relisting ? '（条件の変更）' : ''}`,
    text: [
      `${car}の出品条件をご確認ください。${relisting ? '条件を変更したため、あらためてご同意をお願いします。' : ''}`,
      '',
      `出品価格：${yen(t.listPrice)}`,
      `出品日数：${t.listingDays}日（1か月での売り切りが目安です）`,
      ...t.soldCosts.map((c) => `費用：${c.label} ${yen(c.amount)}`),
      `売れたときの手元残額（見込み）：${yen(t.netIfSold)}（今すぐ買取との差額 ${t.diffVsBuy >= 0 ? '+' : ''}${yen(t.diffVsBuy)}）`,
      `買取保証額：${yen(t.guaranteePrice)}（出品期限まで売れなかったとき。期限後${t.claimDays}日以内にお選びください）`,
      '',
      'マイページで内容と条件をご確認のうえ、「この条件で出品する」を押してください。ご同意いただくまで出品しません。',
      link,
    ].join('\n') + footer,
  };
}

export function stageMessage(car: string, stage: Stage, link: string, extra = ''): Msg {
  const t: Partial<Record<Stage, string>> = {
    listing: `${car}の出品を始めました。${extra}`,
    sold: `${car}が成約しました。担当者から、お引き渡しとお振り込みについてご連絡します。`,
    expired: `${car}の出品期限になりました。買取保証の金額で買い取るか、見送るかをマイページでお選びください。${extra}`,
    guarantee: `${car}を買取保証の金額で買い取ります。担当者から、引き取りの日程と書類についてご連絡します。`,
    closed: `${car}の出品を終了しました。またいつでもご相談ください。`,
    lapsed: `${car}の買取保証を使う期限が過ぎました。あらためて査定をご希望の場合はマイページからお申し込みください。`,
    stopped: `${car}の出品・ご案内を停止しました。`,
  };
  return { title: '【BUYMO】出品の状況のお知らせ', text: `${t[stage] ?? ''}\n${link}${footer}` };
}

export function buyNextInvite(car: string, link: string): Msg {
  return { title: '【BUYMO】次のお車はお決まりですか', text: `${car}のお取引ありがとうございます。次のお車をお探しでしたら、ご希望（車種・ご予算・時期）をマイページから登録できます。条件に合うお車が出たらお知らせします。\n${link}${footer}` };
}

/** メール用の HTML（本文はテキストをそのまま段落にする。URL はリンクにする） */
export function toHtml(m: Msg): string {
  const body = esc(m.text).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/\n/g, '<br>');
  return `<div style="font-family:sans-serif;font-size:15px;line-height:1.8;color:#1f2937">${body}</div>`;
}

/** 社内向け（担当者が分かるように案件IDと管理画面のリンクを入れる。お客様には送らない） */
export function opsMessage(event: string, car: string, appraisalId: string, adminUrl: string, lines: string[] = []): Msg {
  return { title: `【BUYMO】${event}｜${car}`, text: [`${event}`, `お車：${car}`, `査定ID：${appraisalId}`, ...lines, adminUrl].join('\n') };
}
