// 保存先の抽象。本番は Supabase（supabase-store.ts）、テストモードとテストはメモリ（JSONにしてブラウザに保存できる）。
import type { Application, ApplicationEvent, Contract, ContractEvent, LedgerEntry, Notification, Partner, PartnerEvent, Review, Settings } from './types';

export type Tables = {
  ops_applications: Application;
  ops_application_events: ApplicationEvent;
  ops_notifications: Notification;
  ops_partners: Partner;
  ops_partner_events: PartnerEvent;
  ops_ledger: LedgerEntry;
  ops_contracts: Contract;
  ops_contract_events: ContractEvent;
  ops_reviews: Review;
};
export type TableName = keyof Tables;

/** 一意の列（同じ値は2回入らない＝冪等性） */
export const UNIQUE: Partial<Record<TableName, string[]>> = {
  ops_notifications: ['dedupe_key'],
  ops_ledger: ['idempotency_key'],
};

export interface CoreStore {
  /** 保存先が使えるか（本番でテーブル未作成なら false） */
  ready(): Promise<boolean>;
  /** 一意の列が既にあれば入れずに null を返す */
  insert<T extends TableName>(table: T, row: Tables[T]): Promise<Tables[T] | null>;
  /** where を渡すと、今の値が一致するときだけ更新する（しなければ null）。同時に処理しても1回だけにするため */
  update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>, where?: Partial<Tables[T]>): Promise<Tables[T] | null>;
  get<T extends TableName>(table: T, id: string): Promise<Tables[T] | null>;
  list<T extends TableName>(table: T, where?: Partial<Tables[T]>): Promise<Tables[T][]>;
  getSettings(): Promise<Partial<Settings>>;
  saveSettings(s: Settings): Promise<void>;
  /** 申込の連番 */
  nextNo(): Promise<number>;
}

export type MemoryData = { [K in TableName]: Tables[K][] } & { settings: Partial<Settings>; seq: number };
export const emptyData = (): MemoryData => ({
  ops_applications: [], ops_application_events: [], ops_notifications: [], ops_partners: [], ops_partner_events: [],
  ops_ledger: [], ops_contracts: [], ops_contract_events: [], ops_reviews: [], settings: {}, seq: 0,
});

export class MemoryCoreStore implements CoreStore {
  data: MemoryData;
  constructor(data?: MemoryData) { this.data = data ? { ...emptyData(), ...structuredClone(data) } : emptyData(); }
  async ready() { return true; }
  async insert<T extends TableName>(table: T, row: Tables[T]) {
    const rows = this.data[table] as Tables[T][];
    for (const col of UNIQUE[table] ?? []) {
      const v = (row as Record<string, unknown>)[col];
      if (rows.some((r) => (r as Record<string, unknown>)[col] === v)) return null;
    }
    rows.push(structuredClone(row));
    return structuredClone(row);
  }
  async update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>, where?: Partial<Tables[T]>) {
    const r = (this.data[table] as Tables[T][]).find((x) => (x as { id: string }).id === id);
    if (!r || Object.entries(where ?? {}).some(([k, v]) => (r as Record<string, unknown>)[k] !== v)) return null;
    Object.assign(r, patch);
    return structuredClone(r);
  }
  async get<T extends TableName>(table: T, id: string) {
    const r = (this.data[table] as Tables[T][]).find((x) => (x as { id: string }).id === id);
    return r ? structuredClone(r) : null;
  }
  async list<T extends TableName>(table: T, where?: Partial<Tables[T]>) {
    const rows = this.data[table] as Tables[T][];
    const w = Object.entries(where ?? {});
    return structuredClone(rows.filter((r) => w.every(([k, v]) => (r as Record<string, unknown>)[k] === v)));
  }
  async getSettings() { return structuredClone(this.data.settings); }
  async saveSettings(s: Settings) { this.data.settings = structuredClone(s); }
  async nextNo() { return ++this.data.seq; }
  toJSON(): MemoryData { return structuredClone(this.data); }
}

/** id（UUID）。テストでは決まった値を使えるように差し替え可能 */
export const newId = (): string => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `id-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`);
