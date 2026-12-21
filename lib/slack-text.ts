// Slack 通知の文面づくり（#車買取）。
//
// - text（スマホの通知・プレビューに出る文）：* などの記号を使わず、見出し1行＋「項目：値」を1行ずつ並べる。
//   通知では太字の記号が描画されず「*新規受付*」のように * がそのまま見えるため。
// - blocks（Slack の画面に出る本文）の太字：* の外側は必ず半角スペースか改行にする。
//   「*ジャンル*サイト…」「*新規受付*（…」のように * のすぐ外に日本語や全角記号が続くと、太字にならず * が残る。

/** Slack の特殊文字（& < >）を表示用に置き換える */
export const slackEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** 太字（外側に半角スペースを付けて、前後に日本語が続いても崩れないようにする） */
export const slackBold = (s: string) => ` *${s.replace(/\*/g, '＊')}* `;

/** 通知用のプレーンな文：見出し1行＋「項目：値」の行（値が空の行は「—」） */
export function slackPlainText(title: string, items: [label: string, value: string | null | undefined][]): string {
  const clean = (v: string) => v.replace(/\s*\n\s*/g, ' ').trim();
  return [clean(title), ...items.map(([k, v]) => `${k}：${clean(v ?? '') || '—'}`)].join('\n');
}

/**
 * mrkdwn の太字が崩れる書き方を探す（テスト用）。
 * 「*」の対のうち、開く * の前、または閉じる * の後ろが、行頭・行末・空白以外になっているものを返す。
 */
export function brokenSlackBold(mrkdwn: string): string[] {
  const bad: string[] = [];
  for (const line of mrkdwn.split('\n')) {
    const re = /\*([^*\n]+)\*/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(line))) {
      const before = line[m.index - 1];
      const after = line[m.index + m[0].length];
      if ((before !== undefined && before !== ' ') || (after !== undefined && after !== ' ')) bad.push(m[0]);
    }
  }
  return bad;
}
