// ステップメールの本番の設定・DB とのつなぎ（サーバー専用）。
import { createServiceClient } from '@/lib/supabase/service';
import { boardOf, contractsForLeads, dealSecret, dealToken, loadFacts, ownerOf, siteUrl } from '@/lib/deal/service';
import { readCronStart } from '@/lib/cron-start';
import type { StepEnv } from '@/lib/step-mail/engine';
import { DEFAULT_DAILY_CAP, STEP_MAIL_SINCE, type StepConfig } from '@/lib/step-mail/core';

/** 保存先（app_settings は公開で読めるので、担当者名などは入れない。だれが変えたかは audit_logs に残す） */
export const STEP_MAIL_KEY = 'step_mail';
export type StepSetting = { mode: 'on' | 'off'; since?: string | null };

const later = (a: string, b?: string | null) => (b && !Number.isNaN(Date.parse(b)) && Date.parse(b) > Date.parse(a) ? b : a);

/** 設定を組み立てる（env は強制停止・上限の変更に使う） */
export function stepConfig(setting: StepSetting | null, env: Record<string, string | undefined>, cronStart: Date | null = null): StepConfig {
  const cap = Number(env.STEP_MAIL_DAILY_CAP);
  const base = { since: later(later(STEP_MAIL_SINCE, setting?.since), cronStart?.toISOString()), cap: Number.isInteger(cap) && cap >= 1 && cap <= 500 ? cap : DEFAULT_DAILY_CAP };
  if (env.VERCEL_ENV !== 'production') return { ...base, on: false, reason: '本番以外の環境では送りません' };
  if (env.STEP_MAIL_MODE === 'off') return { ...base, on: false, reason: '環境変数 STEP_MAIL_MODE=off で止めています' };
  if (setting?.mode === 'off') return { ...base, on: false, reason: '管理画面で止めています' };
  return { ...base, on: true, reason: null };
}

export async function loadStepSetting(): Promise<StepSetting | null> {
  const { data, error } = await createServiceClient().from('app_settings').select('value').eq('key', STEP_MAIL_KEY).maybeSingle();
  if (error) throw new Error(error.message);
  const v = (data as { value?: StepSetting } | null)?.value;
  return v && (v.mode === 'on' || v.mode === 'off') ? v : null;
}

/** 止める／再開する。再開したときは、その時点より後に段階へ入った案件だけを対象にする（止めていた間の分をまとめて送らない） */
export async function saveStepMode(mode: 'on' | 'off', now = new Date()): Promise<string | null> {
  const cur = await loadStepSetting();
  const value: StepSetting = { mode, since: mode === 'on' ? now.toISOString() : cur?.since ?? null };
  const { error } = await createServiceClient().from('app_settings').upsert({ key: STEP_MAIL_KEY, value, updated_at: now.toISOString() }, { onConflict: 'key' });
  return error ? error.message : null;
}

export async function liveConfig(): Promise<StepConfig> {
  if (!dealSecret()) return { ...stepConfig(null, process.env), on: false, reason: '専用画面のリンクの鍵がありません' };
  try { const [setting, start] = await Promise.all([loadStepSetting(), readCronStart()]); return stepConfig(setting, process.env, start); }
  catch { return { ...stepConfig(null, process.env), on: false, reason: '設定を読めないため、送信を見合わせています' }; }
}

const LINK_DAYS = 30;
export function liveStepEnv(): StepEnv {
  return {
    config: liveConfig,
    owner: (lead) => ownerOf(lead),
    contracts: (leads) => (leads.length ? contractsForLeads(leads) : Promise.resolve(new Map())),
    facts: (lead, owner) => loadFacts(lead, { owner, board: false }),
    board: (lead) => boardOf(lead),
    links(lead, issuedAt) {
      const view = dealToken('view', lead, new Date(issuedAt.getTime() + LINK_DAYS * 86_400_000));
      const stop = dealToken('stop', lead, new Date(issuedAt.getTime() + 365 * 86_400_000));
      if (!view || !stop) return null;
      const s = siteUrl();
      return {
        deal: `${s}/deal/${lead.id}/open?t=${view}`,
        status: `${s}/status${lead.case_id ? `?no=${encodeURIComponent(lead.case_id)}` : ''}`,
        stop: `${s}/mail-stop/${lead.id}?t=${stop}`,
        stopPost: `${s}/api/deal/stop?id=${lead.id}&t=${stop}`,
      };
    },
  };
}
