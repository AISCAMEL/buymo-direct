/**
 * 表示を止めずに読み込むスタイルシート（Google Fonts 用）。
 * 通常の <link rel="stylesheet"> だと、120KBほどある日本語フォントのCSSを読み終わるまで1画面目が真っ白になるため、
 * media="print" で後回しにし、読み終わったら全体に適用する。それまでは端末の日本語フォントで表示する。
 */
export function asyncStylesheet(href: string): string {
  return `<link rel="stylesheet" href="${href}" media="print" onload="this.onload=null;this.media='all'" /><noscript><link rel="stylesheet" href="${href}" /></noscript>`;
}
