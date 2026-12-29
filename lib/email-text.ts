// HTML メールから、プレーンテキスト版を作る（HTML を表示しないメールアプリ・通知用）。
// リンクは「文字」の次の行に URL だけを置く。前後に文字が付くと、アプリによってはタップできないため。

const decode = (s: string) => s
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const strip = (s: string) => s.replace(/<[^>]*>/g, '');

export function htmlToText(html: string): string {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(head|style|script)\b[\s\S]*?<\/\1>/gi, '')
    // 本文中の改行は残す（表の写真・備考など）。連続する空白だけまとめる
    .replace(/[ \t]+/g, ' ')
    .replace(/<a\b[^>]*?\shref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, inner: string) => {
      const label = strip(inner).trim();
      if (!/^https?:\/\//i.test(href)) return label;
      return label && label !== href ? `\n${label}\n${href}\n` : `\n${href}\n`;
    })
    .replace(/<\/th>\s*<td\b[^>]*>/gi, '：')
    .replace(/<li\b[^>]*>/gi, '\n・')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|tr|ul|ol|table)>/gi, '\n');
  return decode(strip(text)).split('\n').map((l) => l.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
