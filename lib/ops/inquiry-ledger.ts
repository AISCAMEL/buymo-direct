// 問い合わせごとの成果課金台帳（記録・重複判定・無効判定・申立て期限・月次請求・未払い）。法務確認前の案。
// DB案：docs/setup/proposed/2026-12-17_ops_c_policy.sql の inquiry_ledger / monthly_statements / dunning_events。
// 単価は未確定のため金額は null のまま扱い、画面では「未確定」と出す。本番の課金処理は変更していない。

import { INQUIRY_RULES, judge, disputeOpen, type Inquiry, type Verdict } from './listing-inquiry';
import { canReceiveInquiry, type PartnerAccount } from './partner-account';

export type DisputeState = 'none' | 'open' | 'accepted' | 'rejected';
export type LedgerEntry = {
  inquiryId: string;
  shopId: string;
  at: string;
  /** 'YYYY-MM'（日本時間） */
  month: string;
  verdict: Verdict;
  /** 自動判定と申立ての結果をふまえた最終の課金対象か */
  billable: boolean;
  /** 上限を超えた分（課金なし） */
  overCap: boolean;
  dispute: DisputeState;
  disputeReason?: string;
  /** 申立ての期限（ISO） */
  disputeDeadline: string;
};

const DAY = 86_400_000;
export const jstMonth = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3_600_000).toISOString().slice(0, 7);

/** 問い合わせを台帳に記録する。受け付けられない店（無料登録・未同意・未払い停止）は記録しない（null）。 */
export function record(inq: Inquiry, shop: PartnerAccount, earlier: LedgerEntry[], earlierInq: Inquiry[]): LedgerEntry | null {
  if (!canReceiveInquiry(shop)) return null;
  const v = judge(inq, earlierInq);
  const month = jstMonth(inq.at);
  const usedThisMonth = earlier.filter((e) => e.shopId === inq.shopId && e.month === month && e.billable).length;
  const overCap = v.billable && shop.monthCap != null && usedThisMonth >= shop.monthCap;
  return {
    inquiryId: inq.id,
    shopId: inq.shopId,
    at: inq.at,
    month,
    verdict: v,
    billable: v.billable && !overCap,
    overCap,
    dispute: 'none',
    disputeDeadline: new Date(new Date(inq.at).getTime() + INQUIRY_RULES.disputeWindowDays.value * DAY).toISOString(),
  };
}

/** まとめて記録（時刻順）。重複判定・上限判定は前の記録を見て行う */
export function buildLedger(inqs: Inquiry[], shops: PartnerAccount[]): LedgerEntry[] {
  const out: LedgerEntry[] = [];
  const seen: Inquiry[] = [];
  for (const q of [...inqs].sort((a, b) => a.at.localeCompare(b.at))) {
    const s = shops.find((x) => x.id === q.shopId);
    if (s) {
      const e = record(q, s, out, seen);
      if (e) out.push(e);
    }
    seen.push(q);
  }
  return out;
}

/** 店舗からの申立て（期限内・課金対象のものだけ） */
export function openDispute(e: LedgerEntry, reason: string, now: Date): LedgerEntry {
  if (!e.billable) throw new Error('課金対象ではない問い合わせは申立て不要');
  if (!disputeOpen(e.at, now)) throw new Error('申立ての期限を過ぎています');
  if (!reason.trim()) throw new Error('理由を書いてください');
  return { ...e, dispute: 'open', disputeReason: reason.trim() };
}

/** 運営の判断（担当者が行う。AIは判断しない） */
export function decideDispute(e: LedgerEntry, accept: boolean): LedgerEntry {
  if (e.dispute !== 'open') throw new Error('申立て中ではない');
  return accept ? { ...e, dispute: 'accepted', billable: false } : { ...e, dispute: 'rejected' };
}

export type StatementState = 'draft' | 'locked' | 'issued' | 'paid' | 'overdue';
export const STATEMENT_LABEL: Record<StatementState, string> = {
  draft: '集計中（申立て期間中の問い合わせあり）',
  locked: '確定（請求書の発行待ち）',
  issued: '請求済み（支払い待ち）',
  paid: '支払い済み',
  overdue: '期限を過ぎて未払い',
};

export type MonthlyStatement = {
  shopId: string;
  month: string;
  total: number;
  billable: number;
  free: number;
  overCap: number;
  disputesOpen: number;
  /** 単価（未確定は null） */
  unitPrice: number | null;
  /** 金額（単価が未確定なら null＝「未確定」と表示） */
  amount: number | null;
  state: StatementState;
  dueAt?: string;
};

/** 月次の集計。申立て中・申立て期間中の問い合わせが残っていれば draft のまま */
export function monthlyStatement(ledger: LedgerEntry[], shopId: string, month: string, now: Date, unitPrice: number | null = null): MonthlyStatement {
  const rows = ledger.filter((e) => e.shopId === shopId && e.month === month);
  const billable = rows.filter((e) => e.billable).length;
  const disputesOpen = rows.filter((e) => e.dispute === 'open').length;
  const pending = rows.some((e) => e.dispute === 'open' || (e.billable && new Date(e.disputeDeadline).getTime() > now.getTime()));
  return {
    shopId, month, total: rows.length, billable,
    free: rows.filter((e) => !e.billable && !e.overCap).length,
    overCap: rows.filter((e) => e.overCap).length,
    disputesOpen, unitPrice,
    amount: unitPrice == null ? null : unitPrice * billable,
    state: pending ? 'draft' : 'locked',
  };
}

export const amountLabel = (s: Pick<MonthlyStatement, 'amount'>) => (s.amount == null ? '未確定（単価は審査後に個別案内）' : `${s.amount.toLocaleString('ja-JP')}円`);

/** 請求の状態の進め方 */
export function issue(s: MonthlyStatement, dueAt: string): MonthlyStatement {
  if (s.state !== 'locked') throw new Error('確定前は請求できない');
  if (s.amount == null) throw new Error('単価が未確定のため請求できない');
  return { ...s, state: 'issued', dueAt };
}
export function markPaid(s: MonthlyStatement): MonthlyStatement {
  if (s.state !== 'issued' && s.state !== 'overdue') throw new Error('請求前');
  return { ...s, state: 'paid' };
}
export function refreshOverdue(s: MonthlyStatement, now: Date): MonthlyStatement {
  if (s.state === 'issued' && s.dueAt && now.getTime() > new Date(s.dueAt).getTime()) return { ...s, state: 'overdue' };
  return s;
}

/** 未払いの督促の段階。最終督促・停止の判断は担当者（AI・自動送信はしない） */
export type DunningStage = { afterDays: number; by: 'notify' | 'ai_call' | 'staff'; action: string; suspends: boolean };
export const DUNNING: DunningStage[] = [
  { afterDays: 1, by: 'notify', action: 'マイページとメールで支払い期限が過ぎたことをお知らせ', suspends: false },
  { afterDays: 7, by: 'ai_call', action: '自動音声（AI）で確認の電話（支払い予定日を伺うだけ。督促の最終判断はしない）', suspends: false },
  { afterDays: 14, by: 'staff', action: '担当者から連絡。掲載の一時停止を判断（停止は担当者の操作）', suspends: true },
];
export function dunningStage(s: MonthlyStatement, now: Date): DunningStage | null {
  if (s.state !== 'overdue' || !s.dueAt) return null;
  const d = (now.getTime() - new Date(s.dueAt).getTime()) / DAY;
  return [...DUNNING].reverse().find((x) => d >= x.afterDays) ?? null;
}

/** 見本の問い合わせ（実在のお客様ではない） */
export const SAMPLE_INQUIRIES: Inquiry[] = [
  { id: 'Q-01', shopId: 'P-003', channel: 'form', contact: 'sample1@example.com', body: '見積もりをお願いします', at: '2026-12-01T10:00:00+09:00' },
  { id: 'Q-02', shopId: 'P-003', channel: 'chat', contact: 'SAMPLE1@example.com', body: '先ほどの件です', at: '2026-12-03T11:00:00+09:00' },
  { id: 'Q-03', shopId: 'P-003', channel: 'reservation', contact: '090-0000-0001', body: '来店予約したい', at: '2026-12-05T09:00:00+09:00' },
  { id: 'Q-04', shopId: 'P-003', channel: 'form', contact: 'test@example.com', body: 'テスト', at: '2026-12-06T09:00:00+09:00', isTest: true },
  { id: 'Q-05', shopId: 'P-003', channel: 'form', contact: 'ad@example.com', body: '広告のご案内', at: '2026-12-07T09:00:00+09:00', isSolicitation: true },
  { id: 'Q-06', shopId: 'P-003', channel: 'phone_tap', contact: '090-0000-0002', body: '電話ボタン', at: '2026-12-08T09:00:00+09:00' },
  { id: 'Q-07', shopId: 'P-003', channel: 'form', contact: '090-0000-0003', body: '在庫はありますか', at: '2026-12-12T09:00:00+09:00' },
  { id: 'Q-08', shopId: 'P-001', channel: 'form', contact: 'x@example.com', body: '無料登録の店への問い合わせ', at: '2026-12-02T09:00:00+09:00' },
];
