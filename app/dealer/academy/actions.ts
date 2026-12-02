'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireDealer } from '@/lib/dealer';
import { createServiceClient } from '@/lib/supabase/service';
import { findLesson, levelOf, STEPS } from '@/lib/academy';
import { createNotification } from '@/lib/notifications';

/** レッスンを修了にする（確認テストは画面側で全問確認してから押せる）。 */
export async function completeLesson(lessonId: string): Promise<void> {
  const { dealer, user } = await requireDealer();
  const f = findLesson(lessonId);
  if (!f) return;
  const svc = createServiceClient();

  const { data: before } = await svc.from('academy_progress').select('lesson_id').eq('dealer_id', dealer.dealerId);
  const prevDone = new Set(((before ?? []) as { lesson_id: string }[]).map((r) => r.lesson_id));
  const prevLevel = levelOf(prevDone);

  const { error } = await svc
    .from('academy_progress')
    .upsert({ dealer_id: dealer.dealerId, lesson_id: lessonId, user_id: user.id }, { onConflict: 'dealer_id,lesson_id' });
  if (error) redirect(`/dealer/academy/${lessonId}?error=1`);

  prevDone.add(lessonId);
  const newLevel = levelOf(prevDone);
  if (newLevel > prevLevel) {
    const s = STEPS.find((x) => x.step === newLevel);
    if (s) {
      await createNotification(user.id, 'system', `${s.name}を修了しました`, s.unlock, '/dealer/academy').catch(() => {});
    }
  }
  revalidatePath('/dealer/academy');
  redirect(f.next ? `/dealer/academy/${f.next.id}?done=${lessonId}` : '/dealer/academy?all=1');
}
