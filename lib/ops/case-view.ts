// マイページの「いまの状況」と「次にやること」を、案件の状態から組み立てる（Preview のモック用・法務確認前）。
// 本番のDB列にはまだつないでいない。つなぐときは CaseSnapshot を各テーブルから作る。

import { KAITORI_STAGES, type KaitoriStage, stageIndex, paymentGate } from './kaitori-contract';

export type DocState = 'missing' | 'received' | 'checking' | 'ok' | 'ng';
export type CaseSnapshot = {
  id: string;
  kind: 'kaitori';
  stage: KaitoriStage;
  vehicle: string;
  /** 予定（ISO文字列） */
  pickupAt?: string;
  callAt?: string;
  callFrom?: string;
  docs: { key: string; label: string; state: DocState; note?: string }[];
  title: { state: 'not_started' | 'submitted' | 'in_progress' | 'done' | 'delayed'; reason?: string; eta?: string };
  payment: { scheduledAt?: string; paidAt?: string; receiptReady?: boolean };
  messages: { at: string; from: string; body: string; unread?: boolean }[];
  reviewRequested?: boolean;
  reviewed?: boolean;
};

export type NextAction = { label: string; due?: string; tone: 'todo' | 'wait' | 'done' | 'alert'; href?: string };

const fmt = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()}（${'日月火水木金土'[d.getDay()]}）${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const formatSchedule = fmt;

/** タイムライン（完了・いま・これから） */
export function timeline(c: CaseSnapshot) {
  const now = stageIndex(c.stage);
  return KAITORI_STAGES.map((s, i) => ({ ...s, state: i < now ? 'done' : i === now ? 'current' : 'todo' as 'done' | 'current' | 'todo' }));
}

/** 次にやること（お客様がやること／待つこと）。上から優先。 */
export function nextActions(c: CaseSnapshot): NextAction[] {
  const a: NextAction[] = [];
  const missing = c.docs.filter((d) => d.state === 'missing' || d.state === 'ng');
  if (c.stage === 'quoted') a.push({ label: '査定額を確認して、契約に進むか選んでください', tone: 'todo' });
  if (stageIndex(c.stage) >= stageIndex('contracted') && stageIndex(c.stage) < stageIndex('title_transferred') && missing.length)
    a.push({ label: `足りない書類が${missing.length}点あります（${missing.map((d) => d.label).join('・')}）`, tone: 'alert' });
  if (c.callAt) a.push({ label: `${c.callFrom ?? '担当者'}からお電話します：${fmt(c.callAt)}`, tone: 'wait' });
  if (c.pickupAt && stageIndex(c.stage) < stageIndex('picked_up')) a.push({ label: `引取予定：${fmt(c.pickupAt)}（前日に陸送業者から電話）`, tone: 'wait' });
  if (c.title.state === 'delayed') a.push({ label: `名義変更が遅れています：${c.title.reason ?? '理由を確認中'}${c.title.eta ? `（見込み ${c.title.eta}）` : ''}`, tone: 'alert' });
  const gate = paymentGate(c.stage);
  if (c.payment.paidAt) a.push({ label: `お振込みしました（${c.payment.paidAt}）。振込控えをご確認ください`, tone: 'done' });
  else if (c.payment.scheduledAt) a.push({ label: `お振込み予定日：${c.payment.scheduledAt}`, tone: 'wait' });
  else if (gate.waitingFor) a.push({ label: `お振込みは「${gate.waitingFor}」の後になります`, tone: 'wait' });
  if (c.stage === 'closed' && !c.reviewed) a.push({ label: 'よろしければ口コミをお願いします（任意）', tone: 'todo' });
  const unread = c.messages.filter((m) => m.unread).length;
  if (unread) a.push({ label: `担当者からの連絡が${unread}件あります`, tone: 'todo' });
  return a;
}

export const TITLE_LABEL: Record<CaseSnapshot['title']['state'], string> = {
  not_started: 'まだ始まっていません', submitted: '書類を提出しました', in_progress: '手続き中', done: '完了', delayed: '遅れています',
};
export const DOC_LABEL: Record<DocState, string> = { missing: '未提出', received: '受領', checking: '確認中', ok: '確認済み', ng: '再提出が必要' };

/** 見本の案件（モック画面用。実在のお客様ではない） */
export const SAMPLE_CASES: Record<string, CaseSnapshot> = {
  docs: {
    id: 'K-SAMPLE-1', kind: 'kaitori', stage: 'contracted', vehicle: 'サンプル：軽自動車（2019年式）',
    callAt: '2026-12-18T10:30:00+09:00', callFrom: 'BUYMO担当',
    pickupAt: '2026-12-20T13:00:00+09:00',
    docs: [
      { key: 'shaken', label: '車検証', state: 'ok' },
      { key: 'id', label: '本人確認書類', state: 'checking' },
      { key: 'irai', label: '申請依頼書', state: 'missing', note: 'BUYMOが郵送した用紙に記入して返送' },
      { key: 'bank', label: '振込先口座', state: 'ng', note: '口座名義がご本人と違います' },
    ],
    title: { state: 'not_started' }, payment: {},
    messages: [{ at: '12/17 15:02', from: 'BUYMO担当', body: '書類のご提出ありがとうございます。口座のご名義をご確認ください。', unread: true }],
  },
  title: {
    id: 'K-SAMPLE-2', kind: 'kaitori', stage: 'inspected', vehicle: 'サンプル：ミニバン（2017年式）',
    docs: [
      { key: 'shaken', label: '車検証', state: 'ok' }, { key: 'inkan', label: '印鑑登録証明書', state: 'ok' },
      { key: 'joto', label: '譲渡証明書', state: 'ok' }, { key: 'ininjo', label: '委任状', state: 'ok' },
    ],
    title: { state: 'delayed', reason: 'ローン会社の所有権解除書類を待っています', eta: '12/24ごろ' },
    payment: {},
    messages: [{ at: '12/16 11:20', from: 'BUYMO担当', body: '現車確認は問題ありませんでした。名義変更を進めます。' }],
  },
  paid: {
    id: 'K-SAMPLE-3', kind: 'kaitori', stage: 'closed', vehicle: 'サンプル：SUV（2020年式）',
    docs: [{ key: 'shaken', label: '車検証', state: 'ok' }],
    title: { state: 'done' }, payment: { scheduledAt: '12/15', paidAt: '12/15', receiptReady: true },
    messages: [{ at: '12/15 09:00', from: 'BUYMO担当', body: 'お振込みしました。振込控えと新しい車検証の写しをお送りします。' }],
  },
};
