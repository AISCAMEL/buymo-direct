// アカデミーの修了状況（サーバー専用）。
import { createServiceClient } from '@/lib/supabase/service';
import { levelOf } from '@/lib/academy';

export type DealerAcademy = {
  /** 修了記録の仕組みが使えるか（SQL未実行なら false。その間はロックをかけない） */
  ready: boolean;
  done: Set<string>;
  level: number;
};

export async function getDealerAcademy(dealerId: string): Promise<DealerAcademy> {
  const svc = createServiceClient();
  const { data, error } = await svc.from('academy_progress').select('lesson_id').eq('dealer_id', dealerId);
  // 読めないとき（SQL未実行・一時的な失敗）はロックしない。
  if (error) return { ready: false, done: new Set(), level: 0 };
  const done = new Set(((data ?? []) as { lesson_id: string }[]).map((r) => r.lesson_id));
  return { ready: true, done, level: levelOf(done) };
}

/** ロック判定：記録の仕組みが動いていて、必要なステップに届いていなければ true */
export function isLocked(a: DealerAcademy, needStep: number): boolean {
  return a.ready && a.level < needStep;
}
