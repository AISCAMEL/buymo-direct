// ステップメールの決まり（計算だけ・DB や送信なし）。
// だれに・いつ・何通目を送るか、送らない理由は何か。送信の記録と重複防止は inquiry_outbox（dedupe_key）で行う。
import { blockedMark, matchBlock, type InquiryBlock } from '@/lib/leads/blocks';
import { boardAhead, dealRecord, isTestLead, jstDate, siteStage, type DealContract, type DealFacts, type DealOwner, type DealStage, type DealView } from '@/lib/deal/core';
import type { Job, Lead } from '@/lib/leads/types';

const DAY = 86_400_000;
const HOUR = 3600_000;

/** この日時より前に段階へ入った案件には送らない（初めて動かした日に、過去の案件へまとめて送らないため） */
export const STEP_MAIL_SINCE = '2026-12-23T00:00:00+09:00';
/** 送ってよい時間帯（日本時間） */
export const SEND_FROM_HOUR = 9;
export const SEND_UNTIL_HOUR = 19;
/** 段階に入ってからこの日数を過ぎたら、もう送らない */
export const STAGE_MAX_DAYS = 14;
/** 完了のお礼は、完了からこの日数を過ぎたら送らない（遅れて届くと不自然なため） */
export const DONE_MAX_DAYS = 3;
export const DEFAULT_DAILY_CAP = 50;

export type MailStage = Extract<DealStage, 'apply' | 'quote' | 'contract' | 'handover' | 'payment' | 'done'>;
/** eve＝引渡し前日。それ以外は、段階に入ってからの日数 */
export type StepKey = 'd0' | 'd1' | 'd2' | 'd3' | 'd5' | 'eve';
export type StepDef = { key: StepKey; days: number; /** お客様の手続きが残っているときだけ送る */ remind: boolean; label: string };
export const STEPS: Record<MailStage, StepDef[]> = {
  apply: [{ key: 'd1', days: 1, remind: true, label: '申込の翌日' }, { key: 'd3', days: 3, remind: true, label: '申込から3日' }],
  quote: [{ key: 'd2', days: 2, remind: true, label: '提示から2日' }, { key: 'd5', days: 5, remind: true, label: '提示から5日' }],
  contract: [{ key: 'd0', days: 0, remind: false, label: '契約の段階に入ったとき' }, { key: 'd2', days: 2, remind: true, label: '2日後' }, { key: 'd5', days: 5, remind: true, label: '5日後' }],
  handover: [{ key: 'd0', days: 0, remind: false, label: '引渡しの段階に入ったとき' }, { key: 'd2', days: 2, remind: true, label: '2日後' }, { key: 'd5', days: 5, remind: true, label: '5日後' }, { key: 'eve', days: 0, remind: false, label: '引渡しの前日' }],
  payment: [{ key: 'd0', days: 0, remind: false, label: '支払いの段階に入ったとき' }],
  done: [{ key: 'd0', days: 0, remind: false, label: '支払いが完了したとき' }],
};
export const isMailStage = (s: DealStage): s is MailStage => s in STEPS;
export const stepKeyOf = (leadId: string, stage: MailStage, step: StepKey) => `step:${leadId}:${stage}:${step}`;
export const stepLabel = (stage: string, step: string): string => STEPS[stage as MailStage]?.find((s) => s.key === step)?.label ?? step;

// ── 時間帯 ──────────────────────────────────────────────────────────

const jstHour = (d: Date) => new Date(d.getTime() + 9 * HOUR).getUTCHours();
export const inSendWindow = (d: Date): boolean => jstHour(d) >= SEND_FROM_HOUR && jstHour(d) < SEND_UNTIL_HOUR;
/** 送ってよい時間ならそのまま、夜間・早朝なら次の朝9時 */
export function nextSendTime(d: Date): Date {
  if (inSendWindow(d)) return d;
  const nine = new Date(`${jstDate(d)}T09:00:00+09:00`);
  return jstHour(d) < SEND_FROM_HOUR ? nine : new Date(nine.getTime() + DAY);
}

// ── 対象の判定 ───────────────────────────────────────────────────────

export type StepConfig = { on: boolean; reason: string | null; since: string; cap: number };
export type Skip = { send: false; code: string; reason: string };
export type Go = { send: true; stage: MailStage; step: StepDef; to: string };
export type Decision = Skip | Go;
const no = (code: string, reason: string): Skip => ({ send: false, code, reason });

export const optoutAt = (lead: Pick<Lead, 'followups'>): string | null => { const v = lead.followups?.optout_at; return typeof v === 'string' && v ? v : null; };

/** 届かない・試験用のアドレス */
export function isDummyEmail(e: string): boolean {
  const domain = e.split('@')[1] ?? '';
  return /(^|\.)example\.(com|net|org|jp|co\.jp)$/.test(domain) || /\.(test|invalid|localhost|example|local)$/.test(domain) || domain === 'test.com';
}

/**
 * 完了のお礼を送ってよいか。状態の「完了」は、売買にならなかった申込を閉じるときにも使うので、
 * 担当者が「完了（支払い済み）」にした案件か、支払いの段階から完了にした案件だけにする
 */
export function dealCompleted(lead: Pick<Lead, 'status' | 'followups'>): boolean {
  const s = dealRecord(lead).stage;
  return lead.status === 'closed' && (s === 'payment' || s === 'done');
}

/** 申込の記録だけで分かる「送らない理由」。null なら次の確認へ */
export function leadSkip(lead: Lead, p: { config: StepConfig; owner: DealOwner; blocks: InquiryBlock[] | null; optedOut: boolean; contract: DealContract | null }): Skip | null {
  if (lead.kind !== 'kaitori') return no('kind', '車買取以外の申込');
  if (blockedMark(lead)) return no('blocked', 'ブロック済み');
  if (lead.status === 'lost') return no('lost', '見送り・キャンセル');
  if (lead.status === 'closed' && !dealCompleted(lead)) return no('closed', '完了済み（支払いまで進んだ記録なし）');
  if (lead.followups?.stopped_at) return no('stopped', '担当者が自動メールを停止');
  if (optoutAt(lead) || p.optedOut) return no('optout', 'お客様が配信停止');
  if (lead.status === 'contacted' || lead.status === 'in_review') return no('handling', '担当者が対応中');
  if (isTestLead(lead)) return no('test', '導線テストの案件');
  if (!lead.email_norm) return no('no_email', 'メールアドレスなし');
  if (!p.owner.email) return no('owner', '本人のメールと確かめられない（別の連絡先の申込がまとまっている）');
  if (isDummyEmail(p.owner.email)) return no('dummy', '試験用のメールアドレス');
  if (p.blocks === null) return no('block_check', 'ブロックの一覧を確認できない（次回にもう一度）');
  if (matchBlock(p.blocks, { email: p.owner.email, phone: lead.phone_norm })) return no('blocked', 'ブロック済みの連絡先');
  if (Date.parse(siteStage(lead, p.contract).at) < Date.parse(p.config.since)) return no('before', 'ステップメールを始める前からの案件');
  return null;
}

/** 段階・契約・案件ボードを見たうえでの判定。sent＝この案件で送った（送る予定の）印 */
export function stepDecision(lead: Lead, p: { config: StepConfig; owner: DealOwner; facts: DealFacts; view: DealView; sent: Set<string>; now: Date }): Decision {
  const { facts, view, now } = p;
  const { stage, at } = siteStage(lead, facts.contract);
  if (!isMailStage(stage)) return no('ended', '終了した案件');
  if (facts.journey?.listing) return no('listing', '出品の手続きで別にご案内中');
  if (stage === 'quote' && facts.journey?.choice) return no('answered', 'お客様の返事が届いている（担当者が対応中）');
  if (facts.board === 'error') return no('board_check', '案件ボードを確認できない（次回にもう一度）');
  if (boardAhead(stage, facts.board)) return no('board_ahead', '案件ボードのほうが進んでいる（担当者が対応中）');

  const steps = STEPS[stage];
  const wasSent = (k: StepKey) => p.sent.has(stepKeyOf(lead.id, stage, k));
  const on = dealRecord(lead).handover_on;
  if (stage === 'handover' && on) {
    if (jstDate(new Date(now.getTime() + DAY)) === on) return wasSent('eve') ? no('sent', 'この段階のメールは送信済み') : go(stage, 'eve', p.owner);
    if (on <= jstDate(now)) return no('handover_day', '引渡しの当日・引渡し後');
  }
  const elapsed = now.getTime() - Date.parse(at);
  const max = stage === 'done' ? DONE_MAX_DAYS : STAGE_MAX_DAYS;
  if (elapsed > max * DAY) return no('too_old', `段階に入って${max}日を過ぎた`);
  const timed = steps.filter((s) => s.key !== 'eve');
  const due = timed.filter((s) => elapsed >= s.days * DAY);
  if (!due.length) return no('not_yet', '次のメールの日が来ていない');
  // 送りそびれた古いステップは飛ばし、いちばん新しい1通だけ
  const last = due[due.length - 1];
  const lastSent = timed.reduce((n, s, i) => (wasSent(s.key) ? i : n), -1);
  if (wasSent('eve') || lastSent >= timed.indexOf(last)) return no('sent', 'この段階のメールは送信済み（次の日を待っている・上限まで送った）');
  if (last.remind && view.action.who !== 'customer') return no('waiting_buymo', 'お客様の手続きが残っていない（BUYMO側の番）');
  if (stage === 'contract' && last.key === 'd0' && facts.contract?.sent_at && now.getTime() - Date.parse(facts.contract.sent_at) < DAY) return no('contract_mail', '契約書のご案内メールを送ったばかり');
  return { send: true, stage, step: last, to: p.owner.email! };
}
const go = (stage: MailStage, key: StepKey, owner: DealOwner): Go => ({ send: true, stage, step: STEPS[stage].find((s) => s.key === key)!, to: owner.email! });

/** その日に送った（送る予定の）分から、同じ案件・同じ宛先・全体の上限を確かめる */
export function dailyLimit(jobs: Pick<Job, 'id' | 'lead_id' | 'status' | 'sent_at' | 'created_at' | 'payload'>[], d: { leadId: string; to: string; cap: number; now: Date; exceptJobId?: string }): Skip | null {
  const today = jstDate(d.now);
  const mine = jobs.filter((j) => j.id !== d.exceptJobId && j.status !== 'skipped' && j.status !== 'dead' && jstDate(new Date(j.sent_at ?? j.created_at)) === today);
  if (mine.some((j) => j.lead_id === d.leadId || j.payload?.to === d.to)) return no('today', '同じお客様に今日すでに送っている');
  if (mine.length >= d.cap) return no('cap', `1日の上限（${d.cap}通）に達した`);
  return null;
}
