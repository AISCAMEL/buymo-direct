// 申込の一元管理：型と正規化。
export type LeadKind = 'kaitori' | 'haisha' | 'contact';
export type LeadStatus = 'new' | 'contacted' | 'in_review' | 'quoted' | 'won' | 'lost' | 'closed';
export const OPEN_STATUSES: LeadStatus[] = ['new', 'contacted', 'in_review', 'quoted'];
export const STATUS_LABEL: Record<LeadStatus, string> = {
  new: '未対応', contacted: '連絡済み', in_review: '査定中', quoted: '査定額提示・返信待ち', won: '成約', lost: '見送り', closed: '完了',
};

export type JobKind = 'autoreply_email' | 'autoreply_line' | 'ops_email' | 'slack' | 'gas' | 'gas_note' | 'followup_email' | 'digest'
  /** 査定提示〜出品のお知らせ（lib/seller-journey）。中身は送る時点の文面をそのまま持つ */
  | 'notify_email' | 'notify_line'
  /** ステップメール（lib/step-mail）。payload は { stage, step, to } だけで、文面は送る時点の内容で作る */
  | 'step_mail';
export type JobStatus = 'pending' | 'sent' | 'failed' | 'dead' | 'skipped';

/** 受付1件（入口ごとの入力を共通の形に） */
export type LeadInput = {
  kind: LeadKind;
  /** 自動返信の文面の種類（お問い合わせフォームからの買取相談は「お問い合わせ」の文面にする）。省略時は kind */
  replyKind?: LeadKind;
  /** 入口（例：買取LP（軽自動車）・サイトの正式査定・廃車LP・お問い合わせ・マイページ） */
  entry: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  userId?: string | null;
  /** お客様が入力した車両などの要約（1行） */
  summary: string;
  /** お客様が入力した内容（社内通知・台帳用）。申込者向けの文面には使わない項目もあるので、customerLines と分ける */
  lines: string[];
  /** 申込者向けの「受付内容」（お客様が入力した事実だけ） */
  customerLines: string[];
  /** 社内メモ（社内通知・台帳だけ。申込者向けには絶対に出さない） */
  internalNotes?: string | null;
  /** 元の受付データ */
  ref: { table: string; id: string | null };
  /** 案件ボード（GAS）に登録するか（お問い合わせの一部は登録しない） */
  register: boolean;
  /** 流入元など、社内通知にだけ出す項目 */
  source?: string | null;
  photos?: string[];
};

export type Lead = {
  id: string;
  lead_no: number;
  case_id: string | null;
  kind: LeadKind;
  status: LeadStatus;
  name: string | null;
  phone_norm: string | null;
  email_norm: string | null;
  user_id: string | null;
  summary: string | null;
  refs: { table: string; id: string | null; source: string; at: string }[];
  entries: number;
  /** 後追いの記録 { q2: 日時, stopped_at: 日時 }・ブロックの印 { blocked: BlockedMark }・削除の印 { deleted: DeletedMark } */
  followups: Record<string, unknown>;
  status_at: string;
  created_at: string;
  updated_at: string;
};

/** 管理画面から削除した印（論理削除。データは残し、削除済み一覧から戻せる） */
export type DeletedMark = { at: string; by: string | null };

export function deletedMark(lead: Pick<Lead, 'followups'>): DeletedMark | null {
  const d = (lead.followups as Record<string, unknown> | null)?.deleted as Partial<DeletedMark> | undefined;
  return d && typeof d.at === 'string' ? { at: d.at, by: typeof d.by === 'string' ? d.by : null } : null;
}
export const isDeletedLead = (lead: Pick<Lead, 'followups'>): boolean => !!deletedMark(lead);

export type Job = {
  id: string;
  lead_id: string | null;
  kind: JobKind;
  dedupe_key: string;
  status: JobStatus;
  attempts: number;
  next_attempt_at: string;
  last_error: string | null;
  payload: Record<string, unknown>;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
};

export function normPhone(v?: string | null): string | null {
  const d = String(v ?? '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[^0-9]/g, '');
  if (d.length < 9) return null;
  return d.startsWith('81') && d.length >= 11 ? `0${d.slice(2)}` : d;
}

export function normEmail(v?: string | null): string | null {
  const e = String(v ?? '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && !e.endsWith('@line.noreply.buymo.me') ? e : null;
}

export function caseIdFor(leadNo: number): string {
  return `WB-${String(leadNo).padStart(5, '0')}`;
}

/** 再送の間隔（失敗回数ごと）。5回失敗したら dead（手動確認） */
export const RETRY_MINUTES = [10, 60, 360, 1440];
export const MAX_ATTEMPTS = 5;

/** 同じお客様として扱う期間 */
export const DEDUPE_DAYS = 30;

/** 保存も社内への通知もできなかったときの案内 */
export const INTAKE_FAILED = '送信できませんでした。時間をおいてもう一度お試しいただくか、お電話（050-1721-5674）でご連絡ください。';

/** 申込者向けの表示用：電話番号は下4桁だけ見せる（メールの誤送信で番号が漏れないように） */
export function maskPhone(v?: string | null): string {
  const d = String(v ?? '').replace(/[^0-9]/g, '');
  return d.length >= 4 ? `末尾 ${d.slice(-4)}` : '—';
}
