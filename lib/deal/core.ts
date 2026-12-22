// 契約 → 引渡し → 支払いの専用画面（/deal/[id]）とステップメールで共通に使う「いまの段階・次にやること・期限・金額」の判定。
// 計算だけの部品（DB・通信なし）。対象は車買取（inquiries.kind = kaitori）。
// 段階の元になるもの：申込の一元管理の状態（inquiries.status）＋ followups.deal（契約より後の段階）＋ 電子契約の状態 ＋ 案件ボードの段階。
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Lead } from '@/lib/leads/types';

const DAY = 86_400_000;
export const DEAL_TEL = '050-1721-5674';
export const DEAL_LINE_URL = 'https://lin.ee/XgqhlBu';
export const DEAL_TEST_MARK = '導線テスト';

export type DealStage = 'apply' | 'quote' | 'contract' | 'handover' | 'payment' | 'done' | 'lost';
/** 画面に並べる順（見送りは並べない） */
export const DEAL_STAGES: Exclude<DealStage, 'lost'>[] = ['apply', 'quote', 'contract', 'handover', 'payment', 'done'];
export const DEAL_STAGE_LABEL: Record<DealStage, string> = { apply: '査定', quote: '提示', contract: '契約', handover: '引渡し', payment: '支払い', done: '完了', lost: '見送り' };
export const stageRank = (s: DealStage): number => (s === 'lost' ? -1 : DEAL_STAGES.indexOf(s));

// ── 必要書類 ─────────────────────────────────────────────────────────

export type CarType = 'normal' | 'kei';
export type DocState = 'todo' | 'ok' | 'ng' | 'na';
export const DOC_STATE_LABEL: Record<DocState, string> = { todo: '未確認', ok: '確認済み', ng: '出し直しが必要', na: '不要' };
export type DocDef = { key: string; label: string; hint?: string; href?: string };
/** 売る方の書類（/documents/necessary と同じ内容） */
export const DEAL_DOCS: Record<CarType, DocDef[]> = {
  normal: [
    { key: 'joto', label: '譲渡証明書', hint: '実印を押したもの', href: '/files/joto-shomeisho.pdf' },
    { key: 'ininjo', label: '委任状', hint: '実印を押したもの', href: '/files/ininjo.pdf' },
    { key: 'inkan', label: '印鑑登録証明書', hint: '発行から3ヶ月以内' },
    { key: 'shaken', label: '車検証（原本）' },
    { key: 'tax', label: '自動車税納税証明書' },
    { key: 'jibai', label: '自賠責保険証明書' },
    { key: 'recycle', label: 'リサイクル券' },
  ],
  kei: [
    { key: 'shinsei', label: '申請依頼書', href: '/files/shinsei-irai.pdf' },
    { key: 'shaken', label: '車検証（原本）' },
    { key: 'tax', label: '軽自動車税納税証明書' },
    { key: 'jibai', label: '自賠責保険証明書' },
    { key: 'recycle', label: 'リサイクル券' },
  ],
};

// ── 担当者が入れる内容（inquiries.followups.deal） ─────────────────────

export type SetStage = 'contract' | 'handover' | 'payment' | 'done';
export const SET_STAGES: SetStage[] = ['contract', 'handover', 'payment', 'done'];
export type DealRecord = {
  stage?: SetStage;
  stage_at?: string;
  car_type?: CarType;
  /** 引渡し日・書類の期限・お支払いの期限（YYYY-MM-DD・日本時間） */
  handover_on?: string | null;
  handover_place?: string | null;
  docs_due?: string | null;
  pay_due?: string | null;
  /** 売買代金・手付金・調整額（減額はマイナス）。電子契約があればそちらの代金・手付金を優先 */
  price?: number | null;
  deposit?: number | null;
  adjust?: number | null;
  adjust_note?: string | null;
  docs?: Record<string, DocState>;
  /** お客様の画面に出す連絡事項 */
  note?: string | null;
};
export function dealRecord(lead: Pick<Lead, 'followups'>): DealRecord {
  const d = (lead.followups as Record<string, unknown> | null)?.deal;
  return d && typeof d === 'object' ? (d as DealRecord) : {};
}

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

/** 管理画面の入力を保存できる形にする。直せないものは理由を返す */
export function cleanDealInput(raw: Record<string, unknown>): { ok: true; patch: Omit<DealRecord, 'stage' | 'stage_at'> } | { ok: false; error: string } {
  const patch: Omit<DealRecord, 'stage' | 'stage_at'> = {};
  const carType: CarType = raw.car_type === 'kei' ? 'kei' : 'normal';
  patch.car_type = carType;
  for (const [k, label] of [['handover_on', '引渡し日'], ['docs_due', '書類の期限'], ['pay_due', 'お支払いの期限']] as const) {
    const v = String(raw[k] ?? '').trim();
    if (v && !isDate(v)) return { ok: false, error: `「${label}」の日付を確かめてください` };
    patch[k] = v || null;
  }
  for (const [k, label, neg] of [['price', '売買代金', false], ['deposit', '手付金', false], ['adjust', '調整額', true]] as const) {
    const v = String(raw[k] ?? '').normalize('NFKC').replace(/[,円\s¥]/g, '');
    if (!v) { patch[k] = null; continue; }
    if (!(neg ? /^-?\d{1,9}$/ : /^\d{1,9}$/).test(v)) return { ok: false, error: `「${label}」は数字で入れてください` };
    patch[k] = Number(v);
  }
  if ((patch.deposit ?? 0) > 0 && patch.price != null && patch.deposit! > patch.price) return { ok: false, error: '手付金が売買代金より大きくなっています' };
  for (const [k, max] of [['handover_place', 120], ['adjust_note', 120], ['note', 500]] as const) patch[k] = String(raw[k] ?? '').trim().slice(0, max) || null;
  const docs: Record<string, DocState> = {};
  for (const d of DEAL_DOCS[carType]) {
    const v = raw[`doc_${d.key}`];
    docs[d.key] = v === 'ok' || v === 'ng' || v === 'na' ? v : 'todo';
  }
  patch.docs = docs;
  return { ok: true, patch };
}

// ── 段階の判定 ───────────────────────────────────────────────────────

export type DealContract = {
  id: string; status: 'draft' | 'sent' | 'agreed' | 'completed'; sent_at: string | null; completed_at: string | null;
  price: number | null; deposit: number | null; pay_due_text: string | null; handover_text: string | null;
  /** お客様が同意したか */
  agreed: boolean;
};
export type DealFacts = {
  contract: DealContract | null;
  /** 本人確認（契約で確認済みか、会員の審査結果） */
  identity: 'verified' | 'pending' | 'rejected' | 'unverified';
  /** 提示した金額（下限・上限）と有効期限 */
  quote: { low: number; high: number; validUntil: string | null } | null;
  /** 査定提示〜出品（seller_journeys）で、お客様に見えている案件か・選択・出品の流れに進んだか */
  journey: { choice: string | null; listing: boolean } | null;
  /** 案件ボード（GAS）の段階の位置（0〜6、見送り -1）。確認できないときは 'error'、案件ボードに無いときは null */
  board: number | null | 'error';
  /** お客様の会員画面の査定ページ（会員の案件だけ） */
  appraisalPath: string | null;
};
export const NO_FACTS: DealFacts = { contract: null, identity: 'unverified', quote: null, journey: null, board: null, appraisalPath: null };

const BOARD_TO_STAGE: DealStage[] = ['apply', 'apply', 'quote', 'quote', 'contract', 'payment', 'done'];

/** サイトの記録だけで決まる段階と、その段階に入った日時 */
export function siteStage(lead: Pick<Lead, 'status' | 'status_at' | 'followups'>, contract: DealContract | null): { stage: DealStage; at: string } {
  if (lead.status === 'lost') return { stage: 'lost', at: lead.status_at };
  if (lead.status === 'closed') return { stage: 'done', at: lead.status_at };
  const live = contract && contract.status !== 'draft' ? contract : null;
  if (lead.status === 'won') {
    const d = dealRecord(lead);
    // 状態を戻してから成約に付け直したときは、前の段階の記録を使わない
    const kept = d.stage && d.stage !== 'done' && d.stage_at && Date.parse(d.stage_at) >= Date.parse(lead.status_at) ? { stage: d.stage as DealStage, at: d.stage_at } : null;
    if (kept && kept.stage !== 'contract') return kept;
    // 契約が完了したら、引渡しの準備へ（担当者が段階を押し忘れても、お客様の画面が止まらない）
    if (live?.status === 'completed' && live.completed_at && (!kept || Date.parse(live.completed_at) >= Date.parse(kept.at))) return { stage: 'handover', at: live.completed_at };
    return kept ?? { stage: 'contract', at: lead.status_at };
  }
  // 担当者が状態を「成約」にする前に契約書を送ったとき
  if (live) return live.status === 'completed' && live.completed_at ? { stage: 'handover', at: live.completed_at } : { stage: 'contract', at: live.sent_at ?? lead.status_at };
  if (lead.status === 'quoted') return { stage: 'quote', at: lead.status_at };
  return { stage: 'apply', at: lead.status_at };
}

/** 案件ボードのほうが先へ進んでいるか（見送りも含む）。進んでいるときは、サイトの記録でメールを送らない */
export function boardAhead(stage: DealStage, board: DealFacts['board']): boolean {
  if (board === null || board === 'error') return false;
  if (board < 0) return stage !== 'lost';
  if (stage === 'apply' && board >= 1) return true; // 担当者が査定中
  return stageRank(BOARD_TO_STAGE[board] ?? 'apply') > stageRank(stage);
}

// ── 期限 ────────────────────────────────────────────────────────────

export const jstDate = (d: Date): string => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
export const jstDateLabel = (ymd: string): string => {
  const d = new Date(`${ymd}T00:00:00Z`);
  return `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日（${'日月火水木金土'[d.getUTCDay()]}）`;
};
export type DueState = 'over' | 'today' | 'soon' | 'ok';
export type Due = { label: string; date: string; text: string; state: DueState; note: string };
/** 期限の表示。3日前から「間近」 */
export function dueOf(label: string, ymd: string, now: Date): Due {
  const left = Math.round((Date.parse(`${ymd}T00:00:00Z`) - Date.parse(`${jstDate(now)}T00:00:00Z`)) / DAY);
  const state: DueState = left < 0 ? 'over' : left === 0 ? 'today' : left <= 3 ? 'soon' : 'ok';
  const note = left < 0 ? `期限を${-left}日過ぎています` : left === 0 ? '本日が期限です' : `あと${left}日`;
  return { label, date: ymd, text: jstDateLabel(ymd), state, note };
}

// ── 画面・メールに出す内容 ────────────────────────────────────────────

export type DealAction = { who: 'customer' | 'buymo' | 'none'; title: string; detail: string; href?: string; cta?: string };
export type CheckItem = { label: string; state: 'done' | 'todo' | 'wait'; href?: string };
export type DealDoc = DocDef & { state: DocState };
export type AmountLine = { label: string; value: number; kind: 'plus' | 'minus' | 'total' | 'info'; note?: string };
export type DealView = {
  id: string; caseId: string | null; car: string; stage: DealStage; stageAt: string; isTest: boolean;
  action: DealAction;
  checks: { stage: DealStage; items: CheckItem[] }[];
  docs: DealDoc[]; missing: DealDoc[]; showDocs: boolean; carType: CarType; carTypeGuessed: boolean;
  amounts: AmountLine[]; amountNote: string | null;
  dues: Due[]; payDueText: string | null; handoverText: string | null;
  contract: { id: string; status: DealContract['status']; agreed: boolean } | null;
  identity: DealFacts['identity'];
  note: string | null; appraisalPath: string | null;
  /** 出品（委託）の流れに進んだ案件。契約→支払いの流れではなく、査定の画面で案内する */
  listing: boolean;
};

export const isTestLead = (lead: Pick<Lead, 'name' | 'summary'>): boolean => [lead.name, lead.summary].some((v) => String(v ?? '').includes(DEAL_TEST_MARK));

export function guessCarType(lead: Pick<Lead, 'summary' | 'refs'>): CarType {
  return /軽自動車|（軽|軽トラ|軽バン/.test(`${lead.summary ?? ''} ${(lead.refs ?? []).map((r) => r.source).join(' ')}`) ? 'kei' : 'normal';
}

const CONTACT = '/deal-contact'; // 差し替え用の印（画面では LINE・電話の案内を出す）

export function buildDealView(lead: Lead, f: DealFacts, now: Date): DealView {
  const d = dealRecord(lead);
  const c = f.contract && f.contract.status !== 'draft' ? f.contract : null;
  const site = siteStage(lead, f.contract);
  // 案件ボードのほうが進んでいれば、お客様にはそちらの段階を見せる（申込状況の画面と同じ考え方）
  let stage = site.stage;
  if (typeof f.board === 'number' && boardAhead(site.stage, f.board)) stage = f.board < 0 ? 'lost' : BOARD_TO_STAGE[f.board] ?? site.stage;
  const listing = !!f.journey?.listing;
  const carType = d.car_type ?? guessCarType(lead);
  const docs: DealDoc[] = DEAL_DOCS[carType].map((x) => ({ ...x, state: d.docs?.[x.key] ?? 'todo' }));
  const missing = docs.filter((x) => x.state === 'todo' || x.state === 'ng');
  const redo = docs.filter((x) => x.state === 'ng');

  // 金額
  const amounts: AmountLine[] = [];
  const price = c?.price ?? d.price ?? null;
  const deposit = c?.deposit ?? d.deposit ?? null;
  let amountNote: string | null = null;
  if (stage !== 'apply' && stage !== 'lost') {
    if (price && stageRank(stage) >= 2) {
      amounts.push({ label: '売買代金', value: price, kind: 'plus', note: c ? '契約書の金額' : undefined });
      if (d.adjust) amounts.push({ label: d.adjust_note || '調整額', value: d.adjust, kind: d.adjust < 0 ? 'minus' : 'plus' });
      if (deposit) amounts.push({ label: '手付金（先にお支払いする分）', value: -deposit, kind: 'minus' });
      amounts.push({ label: stage === 'done' ? '最終のお支払い額' : '残りのお支払い額', value: price + (d.adjust ?? 0) - (deposit ?? 0), kind: 'total' });
      amountNote = '自動車税・リサイクル預託金などの扱いは、契約書の内訳をご確認ください。';
    } else if (f.quote) {
      if (f.quote.low === f.quote.high) amounts.push({ label: 'ご提示した金額', value: f.quote.low, kind: 'total' });
      else amounts.push({ label: 'ご提示した金額（下限）', value: f.quote.low, kind: 'info' }, { label: 'ご提示した金額（上限）', value: f.quote.high, kind: 'info' });
      amountNote = 'お車と書類を確認したうえで、契約書の金額で確定します。';
    }
  }

  // 期限（終わったものは出さない）
  const dues: Due[] = [];
  const validYmd = f.quote?.validUntil ? jstDate(new Date(f.quote.validUntil)) : null;
  if (stage === 'quote' && validYmd) dues.push(dueOf('金額の有効期限', validYmd, now));
  if ((stage === 'contract' || stage === 'handover') && d.docs_due && missing.length) dues.push(dueOf('書類のご準備', d.docs_due, now));
  if ((stage === 'contract' || stage === 'handover') && d.handover_on) dues.push(dueOf('お車の引渡し', d.handover_on, now));
  if ((stage === 'contract' || stage === 'handover' || stage === 'payment') && d.pay_due) dues.push(dueOf('お支払い（BUYMOからのお振り込み）', d.pay_due, now));

  const action = nextAction({ stage, lead, f, c, missing, redo, d, now, listing, quoteExpired: !!validYmd && validYmd < jstDate(now) });

  // チェックリスト
  const after = (s: DealStage) => stageRank(stage) > stageRank(s);
  const st = (done: boolean, wait = false): CheckItem['state'] => (done ? 'done' : wait ? 'wait' : 'todo');
  const identityOk = f.identity === 'verified';
  const checks: DealView['checks'] = [
    { stage: 'contract', items: [
      { label: '契約書の内容を確認して同意する', state: st(!!c?.agreed || after('contract'), !c), href: c ? `/contracts/${c.id}` : undefined },
      { label: '本人確認を済ませる', state: st(identityOk || after('contract'), f.identity === 'pending'), href: identityOk ? undefined : '/dashboard/kyc' },
      { label: 'BUYMOの承諾（契約の完了）', state: st(c?.status === 'completed' || after('contract'), true) },
    ] },
    { stage: 'handover', items: [
      { label: '引渡しの日と場所を決める', state: st(!!d.handover_on || !!c?.handover_text || after('handover')) },
      { label: missing.length ? `必要書類をそろえる（残り${missing.length}点）` : '必要書類をそろえる', state: st(!missing.length || after('handover')), href: '#docs' },
      { label: '車内の荷物・ETCカード・ドライブレコーダーなどを取り出す', state: st(after('handover')) },
      { label: 'お車・鍵・書類を渡す', state: st(after('handover')) },
    ] },
    { stage: 'payment', items: [
      { label: 'BUYMOが書類とお車を確認する', state: st(after('payment'), true) },
      { label: '名義変更などの手続き', state: st(after('payment'), true) },
      { label: 'ご本人名義の口座へお振り込み', state: st(after('payment'), true) },
    ] },
  ];

  return {
    id: lead.id, caseId: lead.case_id, car: String(lead.summary ?? '').split('｜')[0].trim() || 'お車の買取', stage, stageAt: site.at, isTest: isTestLead(lead),
    action, checks, docs, missing, showDocs: !listing && ['quote', 'contract', 'handover', 'payment'].includes(stage), carType, carTypeGuessed: !d.car_type,
    amounts, amountNote, dues,
    payDueText: stage === 'contract' || stage === 'handover' || stage === 'payment' ? c?.pay_due_text ?? null : null,
    handoverText: d.handover_place || c?.handover_text || null,
    contract: c ? { id: c.id, status: c.status, agreed: c.agreed } : null, identity: f.identity, note: d.note ?? null, appraisalPath: f.appraisalPath, listing,
  };
}

function nextAction(x: {
  stage: DealStage; lead: Lead; f: DealFacts; c: DealContract | null; missing: DealDoc[]; redo: DealDoc[]; d: DealRecord; now: Date; listing: boolean; quoteExpired: boolean;
}): DealAction {
  const { stage, f, c, missing, redo, d, now } = x;
  const contact = { href: CONTACT, cta: 'LINEで連絡する' };
  if (stage === 'lost') return { who: 'none', title: '今回は見送りとなりました', detail: 'またいつでもご相談ください。' };
  if (stage === 'done') return { who: 'none', title: 'お取引が完了しました', detail: 'ありがとうございました。契約書の控えは、いつでもご確認いただけます。' };
  if (x.listing) return { who: 'buymo', title: '出品の手続きを進めています', detail: '出品の進み具合は、マイページの査定・買取の画面でご確認ください。', href: x.f.appraisalPath ?? undefined, cta: x.f.appraisalPath ? '査定・買取の画面を開く' : undefined };
  if (stage === 'apply') {
    return x.lead.status === 'new'
      ? { who: 'customer', title: 'お車の写真をLINEで送る', detail: '外装の前後・左右、内装、メーター、車検証の写真があると、金額をより早くご案内できます。写真がなくても査定は進みます。', href: CONTACT, cta: 'LINEで写真を送る' }
      : { who: 'buymo', title: '担当者が査定しています', detail: '査定額が決まりしだい、メールかお電話でお知らせします。そのままお待ちください。' };
  }
  if (stage === 'quote') {
    if (f.journey?.choice) return { who: 'buymo', title: '担当者からの連絡をお待ちください', detail: 'お返事をいただきました。次の手続きを担当者からご案内します。' };
    if (x.quoteExpired) return { who: 'customer', title: '最新の金額を問い合わせる', detail: 'ご提示した金額の有効期限が過ぎています。最新の金額をご案内しますので、ご連絡ください。', ...contact };
    return f.appraisalPath
      ? { who: 'customer', title: '査定額を確認して返事をする', detail: '売却する・相談する・見送るのいずれかをお知らせください。', href: f.appraisalPath, cta: '査定額を確認する' }
      : { who: 'customer', title: '査定額を確認して返事をする', detail: '売却する・相談する・見送るのいずれかを、LINEかお電話でお知らせください。', href: CONTACT, cta: 'LINEで返事をする' };
  }
  const redoAction: DealAction = { who: 'customer', title: `書類を出し直す（${redo.map((r) => r.label).join('・')}）`, detail: '確認の結果、出し直しが必要な書類があります。分からない点は担当者にお尋ねください。', href: '#docs', cta: '書類を確認する' };
  if (stage === 'contract') {
    if (c && !c.agreed) return { who: 'customer', title: '契約書を確認して同意する', detail: '内容を最後までお読みのうえ、よろしければ画面で同意をお願いします。', href: `/contracts/${c.id}`, cta: '契約書を開く' };
    if (c && f.identity !== 'verified' && f.identity !== 'pending') return { who: 'customer', title: f.identity === 'rejected' ? '本人確認の書類を出し直す' : '本人確認を済ませる', detail: '本人確認が済むと、契約が完了します。会員でない方は、担当者が方法をご案内します。', href: '/dashboard/kyc', cta: '本人確認へ進む' };
    if (redo.length) return redoAction;
    if (missing.length) return { who: 'customer', title: '必要書類を準備する', detail: `残り${missing.length}点です。印鑑登録証明書など、役所で取るものから先にご準備ください。`, href: '#docs', cta: '必要書類を見る' };
    return { who: 'buymo', title: c ? 'BUYMOの承諾をお待ちください' : '契約書のご案内をお待ちください', detail: '担当者が内容を確認しています。準備ができしだいご連絡します。' };
  }
  if (stage === 'handover') {
    if (redo.length) return redoAction;
    const decided = !!d.handover_on || !!c?.handover_text; // 契約書に日と場所が書いてあれば決まっている
    if (!decided) return { who: 'customer', title: '引渡しの希望日を伝える', detail: 'ご都合の良い日を2〜3日お知らせください。お引き取りの日程を調整します。', href: CONTACT, cta: 'LINEで希望日を伝える' };
    if (missing.length) return { who: 'customer', title: `必要書類をそろえる（残り${missing.length}点）`, detail: '引渡しの日までに、書類をご準備ください。', href: '#docs', cta: '不足している書類を見る' };
    if (d.handover_on && d.handover_on < jstDate(now)) return { who: 'buymo', title: '引渡しの確認をしています', detail: '担当者が引渡しの完了を確認しています。まだお渡しでない場合は、ご連絡ください。' };
    return { who: 'customer', title: 'お車・鍵・書類を渡す', detail: `${d.handover_on ? `${jstDateLabel(d.handover_on)}にお引き取りします。` : `引渡し：${c?.handover_text}。`}車内の荷物とETCカードを取り出しておいてください。` };
  }
  if (redo.length) return redoAction;
  return { who: 'buymo', title: 'お振り込みをお待ちください', detail: '書類・お車・名義変更の確認が終わりしだい、ご本人名義の口座へお振り込みします。お客様の手続きはありません。' };
}
export const isContactHref = (h?: string): boolean => h === CONTACT;

// ── 見られる人 ───────────────────────────────────────────────────────

/** 最初の受付の連絡先（同じ電話番号・メールの申込は1件にまとまるため、あとから加わった連絡先は本人と決められない） */
export type FirstContact = { userId: string | null; email: string | null } | null;
export type DealOwner = { userId: string | null; email: string | null };
/**
 * 案件の本人。受付が1回だけなら案件の連絡先そのもの。2回以上まとまっているときは、最初の受付と同じ連絡先だけを本人とする
 * （ほかの人が同じ電話番号で申し込んで、案件にメールや会員番号が後から付いても、その人には見せない・送らない）。
 */
export function dealOwner(lead: Pick<Lead, 'entries' | 'user_id' | 'email_norm'>, first: FirstContact): DealOwner {
  if (lead.entries <= 1) return { userId: lead.user_id ?? first?.userId ?? null, email: lead.email_norm };
  if (!first) return { userId: null, email: null };
  const email = first.email?.trim().toLowerCase() || null;
  return { userId: first.userId, email: email && email === lead.email_norm ? email : null };
}

/** ログイン中の人が見てよいか：会員番号の一致か、確認済みメールの一致だけ */
export function ownsDeal(owner: DealOwner, user: { id: string; email?: string | null; email_confirmed_at?: string | null } | null): boolean {
  if (!user) return false;
  if (owner.userId && owner.userId === user.id) return true;
  return !!(owner.email && user.email_confirmed_at && user.email?.trim().toLowerCase() === owner.email);
}

export type LinkPurpose = 'view' | 'stop';
const mac = (body: string, bind: string, secret: string) => createHmac('sha256', secret).update(`${body}|${bind}`).digest('base64url');
/** 署名つきリンクの鍵。用途・案件・期限を署名し、本人のメールが変わったら前のリンクは使えなくする（bind） */
export function signDealToken(purpose: LinkPurpose, id: string, bind: string, secret: string, expiresAt: Date): string {
  const body = `${purpose}.${id}.${Math.floor(expiresAt.getTime() / 1000)}`;
  return `${Buffer.from(body).toString('base64url')}.${mac(body, bind, secret)}`;
}
export function verifyDealToken(token: string | null | undefined, purpose: LinkPurpose, id: string, bind: string, secret: string, now: Date): 'ok' | 'bad' | 'expired' {
  const [b, sig, extra] = String(token ?? '').split('.');
  if (!b || !sig || extra !== undefined) return 'bad';
  const body = Buffer.from(b, 'base64url').toString();
  const [x, y] = [Buffer.from(sig), Buffer.from(mac(body, bind, secret))];
  if (x.length !== y.length || !timingSafeEqual(x, y)) return 'bad';
  const [p, i, exp] = body.split('.');
  if (p !== purpose || i !== id) return 'bad';
  return now.getTime() / 1000 > Number(exp) ? 'expired' : 'ok';
}
