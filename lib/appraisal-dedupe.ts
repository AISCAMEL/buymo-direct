// 査定の申込の二重登録を防ぐ：通信が切れて送り直したときなど、10分以内にまったく同じ内容が届いたら、保存済みの行を使う。
import type { createServiceClient } from '@/lib/supabase/service';

export const RESEND_WINDOW_MS = 10 * 60_000;

const stable = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${k}:${stable(x)}`).join(',')}}`;
  return JSON.stringify(v ?? null);
};

/** 送った項目がすべて同じか（保存済みの行にしかない項目は見ない。jsonb のキーの順番の違いは無視） */
export function sameContent(row: Record<string, unknown>, saved: Record<string, unknown>, ignore: string[] = []): boolean {
  return Object.keys(row).every((k) => ignore.includes(k) || stable(row[k]) === stable(saved[k]));
}

/** 10分以内の同じ申込の id（なければ null。確認できないときも null＝ふだんどおり新しく保存） */
export async function findResent(svc: ReturnType<typeof createServiceClient>, row: Record<string, unknown>, now = new Date()): Promise<string | null> {
  const key = row.contact_phone ? 'contact_phone' : row.user_id ? 'user_id' : null;
  if (!key) return null;
  const { data, error } = await svc.from('appraisal_requests').select('*').eq(key, String(row[key]))
    .gte('created_at', new Date(now.getTime() - RESEND_WINDOW_MS).toISOString()).order('created_at', { ascending: false }).limit(10);
  if (error) return null;
  // 状態は、担当者がすでに進めていることがあるので比べない
  const hit = ((data ?? []) as Record<string, unknown>[]).find((r) => sameContent(row, r, ['status']));
  return hit ? String(hit.id) : null;
}
