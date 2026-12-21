'use client';

import { usePathname } from 'next/navigation';
import { isChatThread } from '@/lib/contact-bar';

/** チャット画面のスマホ表示でだけ中身を隠す（フッターが入力欄の下に続かないように）。PC とほかのページはそのまま。 */
export function HideOnChatMobile({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '';
  return <div className={isChatThread(pathname) ? 'max-sm:hidden' : undefined}>{children}</div>;
}
