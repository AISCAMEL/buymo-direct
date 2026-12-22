// 定期処理（Cron）が初めて動いた日時。止まっていた定期処理を動かし始めた日に、
// それより前にたまっていた分をまとめて送信・公開・変更しないための歯止めに使う。
// 日時は定期処理ごとに持つ：ステップメールを始めたあと、別の処理をあとから動かしても、その間の分をまとめて出さない。
// 一度だけ app_settings に記録し、以後は変えない（公開で読める表なので、日時のほかは入れない）。
import type { CronJobId } from '@/lib/cron-gate';
import { createServiceClient } from '@/lib/supabase/service';

export const CRON_START_KEY = 'cron_started_at'; // ステップメール
export const cronStartKey = (job: CronJobId): string => (job === 'step-mail' ? CRON_START_KEY : `${CRON_START_KEY}:${job}`);
const parse = (v: unknown): Date | null => {
  const at = (v as { at?: unknown } | null)?.at;
  const t = typeof at === 'string' ? Date.parse(at) : NaN;
  return Number.isNaN(t) ? null : new Date(t);
};

/** 記録してある日時。まだ動いていなければ null。読めないときはエラー（呼び出し側は、送らないほうに倒す） */
export async function readCronStart(job: CronJobId = 'step-mail'): Promise<Date | null> {
  const { data, error } = await createServiceClient().from('app_settings').select('value').eq('key', cronStartKey(job)).maybeSingle();
  if (error) throw new Error(`定期処理の開始日時を確認できません: ${error.message}`);
  if (!data) return null;
  const d = parse((data as { value: unknown }).value);
  if (!d) throw new Error('定期処理の開始日時の記録が正しくありません');
  return d;
}

/** 定期処理から呼ぶ。初めてならいまの日時を記録して返す。同時に動いても、先に記録した日時にそろう */
export async function cronStart(job: CronJobId, now = new Date()): Promise<Date> {
  const cur = await readCronStart(job);
  if (cur) return cur;
  const { error } = await createServiceClient().from('app_settings')
    .upsert({ key: cronStartKey(job), value: { at: now.toISOString() }, updated_at: now.toISOString() }, { onConflict: 'key', ignoreDuplicates: true });
  if (error) throw new Error(`定期処理の開始日時を記録できません: ${error.message}`);
  const saved = await readCronStart(job);
  if (!saved) throw new Error('定期処理の開始日時を記録できません');
  return saved;
}

/** 日時が歯止めより前か（歯止めがなければ false） */
export const beforeStart = (at: string | null | undefined, since: Date | null | undefined): boolean => !!since && !!at && Date.parse(at) < since.getTime();
