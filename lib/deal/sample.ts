// 「導線テスト」の見本データ（DB に保存しない・実在のお客様や取引とは関係ない）。見本の画面・文面の確認・自己点検に使う。
import type { Lead } from '@/lib/leads/types';
import { NO_FACTS, buildDealView, jstDate, type DealFacts, type DealStage, type DealView } from '@/lib/deal/core';

const DAY = 86_400_000;
export const SAMPLE_ID = '00000000-0000-4000-8000-000000000000';

export function sampleDeal(stage: DealStage, now: Date): { lead: Lead; facts: DealFacts; view: DealView } {
  const ago = (n: number) => new Date(now.getTime() - n * DAY).toISOString();
  const on = (n: number) => jstDate(new Date(now.getTime() + n * DAY));
  const status = ({ apply: 'new', quote: 'quoted', done: 'closed', lost: 'lost' } as const)[stage as 'apply'] ?? 'won';
  const later = stage === 'handover' || stage === 'payment' || stage === 'done';
  const docs = later ? { joto: 'ok', ininjo: 'ok', inkan: stage === 'handover' ? 'ng' : 'ok', shaken: 'ok', tax: stage === 'handover' ? 'todo' : 'ok', jibai: 'ok', recycle: 'na' } as const : {};
  const lead: Lead = {
    id: SAMPLE_ID, lead_no: 0, case_id: 'TEST-0', kind: 'kaitori', status, name: '導線テスト', phone_norm: null, email_norm: 'test@example.com', user_id: null,
    summary: '【導線テスト】見本の車 2020年 / 50,000km', refs: [], entries: 1, status_at: ago(6), created_at: ago(9), updated_at: ago(0),
    followups: ['contract', 'handover', 'payment', 'done'].includes(stage) ? { deal: { stage, stage_at: ago(2), car_type: 'normal', docs, docs_due: on(stage === 'contract' ? 2 : -1), handover_on: stage === 'contract' ? null : on(stage === 'handover' ? 3 : -2), handover_place: stage === 'handover' ? 'ご自宅（10〜12時）' : null, pay_due: later ? on(5) : null } } : {},
  };
  const facts: DealFacts = {
    ...NO_FACTS,
    identity: later ? 'verified' : 'unverified',
    quote: stage === 'apply' ? null : { low: 1_000_000, high: 1_000_000, validUntil: new Date(now.getTime() + 2 * DAY).toISOString() },
    contract: ['contract', 'handover', 'payment', 'done'].includes(stage)
      ? { id: SAMPLE_ID, status: later ? 'completed' : 'sent', sent_at: ago(5), completed_at: later ? ago(4) : null, price: 1_000_000, deposit: 100_000, pay_due_text: '名義変更の完了を確認した日から3営業日以内（見本）', handover_text: null, agreed: later }
      : null,
  };
  return { lead, facts, view: buildDealView(lead, facts, now) };
}
