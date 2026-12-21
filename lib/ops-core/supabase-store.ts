// 本番の保存先（Supabase の ops_* テーブル。service role で読み書きし、画面側は管理者の確認を先に行う）。
import 'server-only';
import { createServiceClient } from '@/lib/supabase/service';
import type { CoreStore, TableName, Tables } from './store';
import type { Settings } from './types';

const SETTINGS_KEY = 'ops_core';

export class SupabaseCoreStore implements CoreStore {
  private db() { return createServiceClient(); }
  async ready() {
    const r = await this.db().from('ops_applications').select('id').limit(1);
    return !r.error;
  }
  async insert<T extends TableName>(table: T, row: Tables[T]) {
    const { data, error } = await this.db().from(table).insert(row as never).select().maybeSingle();
    if (error) { if (error.code === '23505') return null; throw new Error(`${table}: ${error.message}`); }
    return data as Tables[T];
  }
  async update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>, where?: Partial<Tables[T]>) {
    let q = this.db().from(table).update(patch as never).eq('id', id);
    for (const [k, v] of Object.entries(where ?? {})) q = v === null ? q.is(k, null) : q.eq(k, v as never);
    const { data, error } = await q.select().maybeSingle();
    if (error) throw new Error(`${table}: ${error.message}`);
    return (data as Tables[T]) ?? null;
  }
  async get<T extends TableName>(table: T, id: string) {
    const { data, error } = await this.db().from(table).select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(`${table}: ${error.message}`);
    return (data as Tables[T]) ?? null;
  }
  async list<T extends TableName>(table: T, where?: Partial<Tables[T]>) {
    let q = this.db().from(table).select('*');
    for (const [k, v] of Object.entries(where ?? {})) q = v === null ? q.is(k, null) : q.eq(k, v as never);
    const { data, error } = await q.limit(2000);
    if (error) throw new Error(`${table}: ${error.message}`);
    return (data ?? []) as Tables[T][];
  }
  async getSettings() {
    const { data } = await this.db().from('ops_settings').select('value').eq('key', SETTINGS_KEY).maybeSingle();
    return ((data as { value?: Partial<Settings> } | null)?.value ?? {}) as Partial<Settings>;
  }
  async saveSettings(s: Settings) {
    const { error } = await this.db().from('ops_settings').upsert({ key: SETTINGS_KEY, value: s, updated_at: new Date().toISOString() } as never);
    if (error) throw new Error(`ops_settings: ${error.message}`);
  }
  async nextNo() {
    const { data, error } = await this.db().rpc('ops_next_no');
    if (error) throw new Error(`ops_next_no: ${error.message}`);
    return Number(data);
  }
}

/** 本番で使えるか：本番環境（VERCEL_ENV=production）だけ。Preview は本番DBを共有しているため書き込まない */
export function liveAllowed(env = process.env): boolean {
  return env.VERCEL_ENV === 'production' || env.OPS_LIVE_LOCAL === 'on';
}
