// スマホの画面下にある電話・LINEの相談バーを、ページごとにどう出すか。
//   none   : 出さない（管理画面・加盟店の画面・チャット入力・LINEの中）
//   compact: 小さく出す（査定ページ。主導線はチャットで、電話は小さく残す）
//   full   : 大きく出す（そのほかのページ）
export const NO_CONTACT_BAR = ['/admin', '/dealer', '/messages', '/line'];
export const COMPACT_CONTACT_BAR = ['/listings/valuation'];

export type ContactBarMode = 'none' | 'compact' | 'full';

export function contactBarMode(pathname: string): ContactBarMode {
  const match = (list: string[]) => list.some((p) => pathname === p || pathname.startsWith(p + '/'));
  if (match(NO_CONTACT_BAR)) return 'none';
  if (match(COMPACT_CONTACT_BAR)) return 'compact';
  return 'full';
}

/** 取引メッセージの詳細（/messages/<id>）。スマホでは入力欄を画面下に固定するため、下部メニューとフッターを出さない。 */
export function isChatThread(pathname: string): boolean {
  return /^\/messages\/[^/]+\/?$/.test(pathname);
}
