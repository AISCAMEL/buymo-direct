'use server';

import { redirect } from 'next/navigation';
import { unsubscribeByToken } from '@/lib/newsletter/server';

/** メール内リンクからの配信停止（ログイン不要・合言葉で本人確認）。 */
export async function stopNewsletter(formData: FormData): Promise<void> {
  const token = String(formData.get('token') ?? '');
  const ok = await unsubscribeByToken(token);
  redirect(`/newsletter/unsubscribe?done=${ok ? '1' : '0'}`);
}
