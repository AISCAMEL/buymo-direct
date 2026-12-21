'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { pickSearchParams } from '@/lib/search';

/** 現在の検索条件を保存（要ログイン）。 */
export async function saveSearch(
  name: string,
  params: Record<string, string>
): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: '保存にはログインが必要です' };

  // 検索条件のキーのみ抽出
  const clean = pickSearchParams(params);

  const { error } = await supabase.from('saved_searches').insert({
    user_id: user.id,
    name: name.trim() || '保存した検索',
    params: clean,
  });
  if (error) return { error: error.message };

  revalidatePath('/dashboard/searches');
  return { error: null };
}

/** 保存検索を削除。 */
export async function deleteSavedSearch(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from('saved_searches').delete().eq('id', id).eq('user_id', user.id);
  revalidatePath('/dashboard/searches');
}
