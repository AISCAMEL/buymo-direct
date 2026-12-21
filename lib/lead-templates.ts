// 加盟店・掲載店申込の、担当がコピーして送る文面（メール用・LINE用）。
// システムからは送らない（管理画面でコピーするだけ）。名前・候補日・確定日時・URL を差し込む。
// 決まっていない項目は ｛…｝ のまま残し、送る前に担当が書き換える。
import { fmtJstLong, type LeadRecords, type TemplateKey, type Track } from '@/lib/lead-pipeline';

export const TEL = '050-1721-5674';

export type TemplateInput = {
  name: string | null;
  track: Track;
  records: LeadRecords;
  staff?: string | null;
};
export type FilledTemplate = { key: TemplateKey; name: string; when: string; mailSubject: string; mail: string; line: string };

const PROGRAM: Record<Track, { name: string; short: string }> = {
  franchise: { name: 'バイモFC（車買取フランチャイズ）', short: 'バイモFC' },
  listing: { name: 'BUYMO 掲載店', short: 'BUYMO 掲載店' },
  dealer: { name: 'BUYMO 加盟店', short: 'BUYMO 加盟店' },
};

export const TEMPLATE_META: Record<TemplateKey, { name: string; when: string }> = {
  docs: { name: '資料送付', when: '②資料を送るとき' },
  cand: { name: '候補日のご提示', when: '③候補日を送るとき' },
  fixed: { name: '日時の確定', when: '③確定日時を入れたとき' },
  remind: { name: '面談前リマインド', when: '③面談の前日（夕方）' },
  retry: { name: '連絡がつかないときの再連絡', when: '連絡つかずのとき' },
};
export const TEMPLATE_KEYS: TemplateKey[] = ['docs', 'cand', 'fixed', 'remind', 'retry'];

export function fillTemplate(key: TemplateKey, i: TemplateInput): FilledTemplate {
  const name = (i.name ?? '').trim() || '｛お名前｝';
  const staff = (i.staff ?? '').trim() || '｛担当者名｝';
  const p = PROGRAM[i.track];
  const r = i.records ?? {};
  const c = [0, 1, 2].map((n) => (r.cand?.list?.[n] ? fmtJstLong(r.cand.list[n]) : `｛候補${n + 1}｝`));
  const fix = r.fix?.at ? fmtJstLong(r.fix.at) : '｛確定日時｝';
  const method = r.fix?.method ?? 'Google Meet';
  const url = r.fix?.url || '｛参加URL｝';
  const sig = ['', '──────────', `${p.short} 本部　担当：${staff}`, `電話：${TEL}（24時間受付）`, '運営：合同会社アイズ（福島県いわき市）'];
  const meta = TEMPLATE_META[key];
  let mailSubject = '';
  let mail: string[] = [];
  let line: string[] = [];
  switch (key) {
    case 'docs':
      mailSubject = `【BUYMO】${p.short}の資料をお送りします`;
      mail = [`${name} 様`, '', `${p.name}にお申し込みいただき、ありがとうございます。担当の${staff}です。`, '資料をお送りします。', '', '▼ 資料（PDF）', '｛資料のURL｝', '', '事業の仕組み・本部のサポート・開始までの流れをまとめています。', 'ご不明な点は、30分ほどのオンライン相談（Google Meet）で詳しくご説明します。', '数日以内に、相談の候補日をお送りします。ご希望の日時があれば、このメールにご返信ください。', '', 'お申し込みは加盟の申し込みではありません。相談だけでも大丈夫です。', ...sig];
      line = [`${name} 様`, `${p.short}にお申し込みいただき、ありがとうございます。担当の${staff}です。`, '資料をお送りします👇', '｛資料のURL｝', '', 'ご不明な点は、30分ほどのオンライン相談でご説明します。数日以内に候補日をお送りしますね。', '相談だけでも大丈夫です。'];
      break;
    case 'cand':
      mailSubject = '【BUYMO】オンライン相談の候補日のご案内';
      mail = [`${name} 様`, '', `${p.short}の担当、${staff}です。資料はご覧いただけましたでしょうか。`, 'オンライン相談（Google Meet・30分ほど）の候補日をお送りします。', '', `1. ${c[0]}`, `2. ${c[1]}`, `3. ${c[2]}`, '', 'ご都合のよい番号を、このメールにご返信ください。', 'いずれも合わない場合は、ご都合のよい曜日・時間帯をお知らせいただければ調整します。', '当日はカメラなしでも大丈夫です。その場で決めていただく必要はありません。', ...sig];
      line = [`${name} 様`, 'オンライン相談（30分ほど）の候補日です。', '', `1. ${c[0]}`, `2. ${c[1]}`, `3. ${c[2]}`, '', 'ご都合のよい番号を返信してください（例：「2」）。', '合わない場合は、ご都合のよい曜日・時間帯を教えてください。'];
      break;
    case 'fixed':
      mailSubject = '【BUYMO】オンライン相談の日時が決まりました';
      mail = [`${name} 様`, '', 'オンライン相談の日時が決まりました。ありがとうございます。', '', `■ 日時：${fix}`, `■ 方法：${method}（30分ほど）`, `■ 参加URL：${url}`, '', '前日にあらためてご案内します。', 'ご都合が悪くなったときは、このメールへのご返信かお電話でお知らせください。', ...sig];
      line = [`${name} 様`, 'オンライン相談の日時が決まりました✅', '', `日時：${fix}`, `方法：${method}（30分ほど）`, `参加URL：${url}`, '', '前日にもお知らせします。変更したいときは、このトークで教えてください。'];
      break;
    case 'remind':
      mailSubject = '【明日】オンライン相談のご案内（BUYMO）';
      mail = [`${name} 様`, '', '明日はオンライン相談の日です。', '', `■ 日時：${fix}`, `■ 方法：${method}（30分ほど）`, `■ 参加URL：${url}`, '', '気になっていることを、そのまま聞いてください。資料をお手元にご用意いただくと話が早く進みます。', 'ご都合が悪くなったときは、このメールへのご返信かお電話でお知らせください。', ...sig];
      line = [`${name} 様`, '明日はオンライン相談の日です。', '', `日時：${fix}`, `参加URL：${url}`, '', '時間になったら、上のURLから入ってください。変更したいときは、このトークで教えてください。'];
      break;
    case 'retry':
      mailSubject = `【BUYMO】${p.short}のお申し込みの件でご連絡しました`;
      mail = [`${name} 様`, '', `${p.short}の担当、${staff}です。お申し込みの件で、お電話を差し上げましたがつながらなかったため、メールでご連絡しました。`, '', 'ご都合のよい連絡方法（電話・メール・LINE）と時間帯を、このメールにご返信いただけますか。', 'ご検討をやめられた場合も、ひとことご返信いただければ、こちらからのご連絡を止めます。', ...sig];
      line = [`${name} 様`, `${p.short}の担当、${staff}です。お申し込みの件でお電話しましたが、つながらなかったのでこちらでご連絡しました。`, 'ご都合のよい連絡方法と時間帯を教えてください。', 'ご検討をやめられた場合も、ひとこと返信いただければご連絡を止めます。'];
      break;
  }
  return { key, name: meta.name, when: meta.when, mailSubject, mail: mail.join('\n'), line: line.join('\n') };
}
