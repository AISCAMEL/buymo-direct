// 査定提示 → チャレンジ提案 → 出品 → 売れなかったときの買取保証 → 次は買いたい、の「決まりごと」（純粋な関数）。
// DB・送信には触らない（service.ts から使う。テストはここを直接たたく）。
import { yenOf } from '@/lib/yen';
import { createHmac, timingSafeEqual } from 'crypto';
import { sellerSideEscrowFee } from '@/lib/fees';
import { estimateBuybackTransport } from '@/lib/buyback';
import { PHOTO_GUIDE } from '@/lib/photo-guide';
import { PRICE_RANGES } from '@/lib/constants';
import {
  FEE_ESCROW, FEE_TRANSPORT, GUARANTEE_CONDITIONS, MAX_KM_DURING_LISTING,
  type JourneyConfig, type ReminderTemplate,
} from '@/lib/seller-journey/config';

const DAY = 86_400_000;

// ── 金額の提示（3つの金額＋費用＋手元残額＋差額）───────────────────────────

export type CostLine = { label: string; amount: number };

/** 提示した条件のスナップショット。提示後に設定を変えても、この案件の条件は変わらない */
export type OfferSnapshot = {
  /** 今すぐ買取の金額（この金額で買い取る） */
  buyPrice: number;
  /** BUYMO DIRECT に出品するときの出品価格（買い手が払う金額。お客様の手元に入る金額ではない） */
  listPrice: number;
  /** 出品価格で売れたときの費用（売り手負担） */
  soldCosts: CostLine[];
  /** 出品価格で売れたときの手元残額（見込み）＝出品価格 − 費用 */
  netIfSold: number;
  /** 手元残額（見込み）− 今すぐ買取の金額（＋なら出品のほうが多く残る見込み） */
  diffVsBuy: number;
  /** あらかじめ決めた値下げをした場合 */
  afterDrop: { afterDays: number; percent: number; listPrice: number; netIfSold: number; diffVsBuy: number } | null;
  /** 買取保証額（出品期間内に売れなかったときに、この金額で買い取る） */
  guaranteePrice: number;
  guaranteeCosts: CostLine[];
  /** 買取保証を使ったときの手元残額（見込み） */
  netIfGuarantee: number;
  /** 計算の根拠（画面・通知にそのまま出す） */
  basis: string[];
  /** 買取保証の条件（対象外・金額が変わる条件） */
  conditions: string[];
  presentedAt: string;
  /** 金額の有効期限（この日時までに選ぶ） */
  validUntil: string;
  /** 出品期間（＝買取保証の対象期間）の日数。出品開始から数える */
  listingDays: number;
  /** 出品期限を過ぎてから、買取保証を使うか決められる日数 */
  claimDays: number;
  termsVersion: string;
};

export type OfferInput = {
  buyPrice: number;
  listPrice: number;
  guaranteePrice: number;
  prefecture?: string | null;
};

const yen = (n: number) => `${Math.round(n).toLocaleString('ja-JP')}円`;
const round1000 = (n: number) => Math.round(n / 1000) * 1000;

function costs(cfg: JourneyConfig, when: 'sold' | 'guarantee', price: number, pref?: string | null, now: Date = new Date()): CostLine[] {
  return cfg.fees
    .filter((f) => f.when === 'always' || f.when === when)
    .map((f) => ({
      label: f.label,
      amount: f.amount === FEE_ESCROW ? sellerSideEscrowFee(price, undefined, false, true, now) : f.amount === FEE_TRANSPORT ? estimateBuybackTransport(pref) : Math.max(0, Math.round(f.amount)),
    }));
}
const sum = (c: CostLine[]) => c.reduce((s, x) => s + x.amount, 0);

export type OfferError = 'invalid_amount' | 'guarantee_above_buy' | 'list_below_buy';

/** 3つの金額から、費用・手元残額・差額・期限・条件を計算して提示内容を作る */
export function buildOffer(input: OfferInput, cfg: JourneyConfig, now: Date): { ok: true; offer: OfferSnapshot } | { ok: false; error: OfferError } {
  const buy = Math.round(input.buyPrice);
  const list = Math.round(input.listPrice);
  const g = Math.round(input.guaranteePrice);
  if (![buy, list, g].every((n) => Number.isFinite(n) && n > 0)) return { ok: false, error: 'invalid_amount' };
  // 保証額は「売れなかったときの最低保証」。今すぐ買取より高いと、出品するだけ得になり在庫リスクが大きい
  if (g > buy) return { ok: false, error: 'guarantee_above_buy' };
  if (list < buy) return { ok: false, error: 'list_below_buy' };

  const soldCosts = costs(cfg, 'sold', list, input.prefecture, now);
  const netIfSold = list - sum(soldCosts);
  const step = cfg.priceSteps[0];
  let afterDrop: OfferSnapshot['afterDrop'] = null;
  if (step && step.percent > 0) {
    const dropped = round1000(list * (1 - step.percent / 100));
    const net = dropped - sum(costs(cfg, 'sold', dropped, input.prefecture, now));
    afterDrop = { afterDays: step.afterDays, percent: step.percent, listPrice: dropped, netIfSold: net, diffVsBuy: net - buy };
  }
  const guaranteeCosts = costs(cfg, 'guarantee', g, input.prefecture, now);
  const netIfGuarantee = g - sum(guaranteeCosts);
  const validUntil = new Date(now.getTime() + cfg.offerValidDays * DAY).toISOString();

  const basis = [
    `出品価格 ${yen(list)} − 売れたときの費用 ${yen(sum(soldCosts))} ＝ 手元残額（見込み）${yen(netIfSold)}`,
    `手元残額（見込み）${yen(netIfSold)} − 今すぐ買取 ${yen(buy)} ＝ 差額 ${netIfSold - buy >= 0 ? '+' : ''}${yen(netIfSold - buy)}`,
    afterDrop ? `出品から${afterDrop.afterDays}日で${afterDrop.percent}%値下げした場合：出品価格 ${yen(afterDrop.listPrice)}・手元残額（見込み）${yen(afterDrop.netIfSold)}` : '',
    `買取保証額 ${yen(g)} − 保証を使うときの費用 ${yen(sum(guaranteeCosts))} ＝ 手元残額（見込み）${yen(netIfGuarantee)}`,
    '手元残額は見込みです。実際に売れた金額・値下げ・車の状態によって変わります。',
  ].filter(Boolean);

  return {
    ok: true,
    offer: {
      buyPrice: buy, listPrice: list, soldCosts, netIfSold, diffVsBuy: netIfSold - buy, afterDrop,
      guaranteePrice: g, guaranteeCosts, netIfGuarantee, basis,
      conditions: GUARANTEE_CONDITIONS.map((c) => c.replace('{maxKm}', MAX_KM_DURING_LISTING.toLocaleString('ja-JP'))),
      presentedAt: now.toISOString(), validUntil, listingDays: cfg.listingDays, claimDays: cfg.claimDays, termsVersion: cfg.termsVersion,
    },
  };
}

export function offerExpired(o: Pick<OfferSnapshot, 'validUntil'>, now: Date): boolean {
  return now.getTime() > new Date(o.validUntil).getTime();
}

// ── 3つの期限 ────────────────────────────────────────────────────────

export type Deadlines = {
  /** ① 金額の有効期限（選択期限） */
  offerValidUntil: string;
  /** ② 出品期限＝買取保証の対象期間の終わり（出品開始から listingDays 日。出品前は null） */
  listingUntil: string | null;
  /** ③ 買取保証を使うか決める期限（出品期限から claimDays 日。出品前は null） */
  claimUntil: string | null;
};

export function deadlines(o: Pick<OfferSnapshot, 'validUntil' | 'listingDays' | 'claimDays'>, listingStartedAt: string | null): Deadlines {
  if (!listingStartedAt) return { offerValidUntil: o.validUntil, listingUntil: null, claimUntil: null };
  const end = new Date(listingStartedAt).getTime() + o.listingDays * DAY;
  return { offerValidUntil: o.validUntil, listingUntil: new Date(end).toISOString(), claimUntil: new Date(end + o.claimDays * DAY).toISOString() };
}

export function daysLeft(untilIso: string, now: Date): number {
  return Math.ceil((new Date(untilIso).getTime() - now.getTime()) / DAY);
}

// ── 状態遷移 ─────────────────────────────────────────────────────────

export type Stage =
  | 'offered'      // 3つの金額を提示（選択待ち）
  | 'consult'      // 「相談したい」（担当者から連絡）
  | 'buy_now'      // 今すぐ買取を選択
  | 'declined'     // 見送り
  | 'photos'       // チャレンジする → 写真をそろえる
  | 'terms'        // 出品条件を提示（合意待ち）
  | 'agreed'       // 出品条件に合意
  | 'listing'      // 出品中
  | 'sold'         // 成約
  | 'expired'      // 出品期限まで売れなかった（買取保証を使うか選択待ち）
  | 'guarantee'    // 買取保証で買い取る
  | 'closed'       // 売れなかった後に見送り
  | 'lapsed'       // 保証を使う期限を過ぎた
  | 'stopped';     // 途中でやめた（出品取り下げ・他で売れた等）

export const STAGE_LABEL: Record<Stage, string> = {
  offered: '金額のご提示（選択待ち）', consult: 'ご相談（担当者から連絡）', buy_now: '今すぐ買取', declined: '見送り',
  photos: '出品の準備（写真）', terms: '出品条件のご確認（合意待ち）', agreed: '出品条件に合意済み（出品準備中）',
  listing: '出品中', sold: '成約', expired: '出品期限（保証を使うか選択待ち）', guarantee: '買取保証で買取',
  closed: '見送り（出品終了）', lapsed: '保証の選択期限切れ', stopped: '停止',
};

export const TERMINAL: Stage[] = ['buy_now', 'declined', 'sold', 'guarantee', 'closed', 'lapsed', 'stopped'];

export type Choice = 'challenge' | 'buy_now' | 'consult' | 'decline';

export type JourneyState = {
  stage: Stage;
  offer: OfferSnapshot | null;
  /** 現在の出品条件（提示中・合意済み）。version は提示ごとに増える */
  terms: (ListingTerms & { version: number }) | null;
  agreedVersion: number | null;
  listingStartedAt: string | null;
};

export type ListingTerms = {
  listPrice: number;
  listingDays: number;
  soldCosts: CostLine[];
  netIfSold: number;
  diffVsBuy: number;
  guaranteePrice: number;
  netIfGuarantee: number;
  claimDays: number;
  priceSteps: { afterDays: number; percent: number }[];
  conditions: string[];
  /** 出品中の車の扱い（保管・乗り続けるか・走行距離の上限・見学/試乗・鍵と書類・途中でやめる場合） */
  care: string[];
  basis: string[];
  termsVersion: string;
};

export type Action =
  | { type: 'choose'; choice: Choice }
  | { type: 'present_terms'; terms: ListingTerms }
  | { type: 'agree'; version: number }
  | { type: 'start_listing' }
  | { type: 'sold' }
  | { type: 'expire' }
  | { type: 'claim' }
  | { type: 'decline_claim' }
  | { type: 'lapse' }
  | { type: 'stop' }
  | { type: 'reoffer' };

export type Rejection =
  | 'offer_expired' | 'already_chosen' | 'no_offer' | 'not_allowed' | 'terms_changed'
  | 'not_agreed' | 'not_yet_due' | 'claim_expired' | 'terminal';

export type StepResult = { ok: true; next: JourneyState; event: string } | { ok: false; error: Rejection };

const CHOICE_STAGE: Record<Choice, Stage> = { challenge: 'photos', buy_now: 'buy_now', consult: 'consult', decline: 'declined' };

/** 1つの操作で状態を進める。許されない操作は理由つきで断る（画面・API のどちらから来ても同じ判定） */
export function step(s: JourneyState, a: Action, now: Date): StepResult {
  const ok = (patch: Partial<JourneyState>, event: string): StepResult => ({ ok: true, next: { ...s, ...patch }, event });
  if (TERMINAL.includes(s.stage) && a.type !== 'reoffer') return { ok: false, error: 'terminal' };
  switch (a.type) {
    case 'choose': {
      if (!s.offer) return { ok: false, error: 'no_offer' };
      if (s.stage !== 'offered') return { ok: false, error: 'already_chosen' };
      if (offerExpired(s.offer, now)) return { ok: false, error: 'offer_expired' };
      return ok({ stage: CHOICE_STAGE[a.choice] }, `choose:${a.choice}`);
    }
    case 'reoffer':
      // 担当者の再提示（相談・期限切れ・見送りのあと）。出品中以降は再提示しない
      if (['photos', 'terms', 'agreed', 'listing', 'sold', 'expired', 'guarantee'].includes(s.stage)) return { ok: false, error: 'not_allowed' };
      return ok({ stage: 'offered', terms: null, agreedVersion: null }, 'reoffer');
    case 'present_terms': {
      if (!['photos', 'terms', 'agreed', 'listing'].includes(s.stage)) return { ok: false, error: 'not_allowed' };
      const version = (s.terms?.version ?? 0) + 1;
      // 出品中の条件変更（値下げ等）は、出品は続けたまま再合意を待つ
      return ok({ stage: s.stage === 'listing' ? 'listing' : 'terms', terms: { ...a.terms, version } }, `terms:v${version}`);
    }
    case 'agree':
      if (!s.terms) return { ok: false, error: 'not_allowed' };
      if (a.version !== s.terms.version) return { ok: false, error: 'terms_changed' };
      if (s.agreedVersion === a.version) return { ok: false, error: 'already_chosen' };
      if (!['terms', 'listing'].includes(s.stage)) return { ok: false, error: 'not_allowed' };
      return ok({ stage: s.stage === 'listing' ? 'listing' : 'agreed', agreedVersion: a.version }, `agree:v${a.version}`);
    case 'start_listing':
      if (s.stage !== 'agreed' || !s.terms || s.agreedVersion !== s.terms.version) return { ok: false, error: 'not_agreed' };
      return ok({ stage: 'listing', listingStartedAt: now.toISOString() }, 'listing_started');
    case 'sold':
      if (s.stage !== 'listing') return { ok: false, error: 'not_allowed' };
      return ok({ stage: 'sold' }, 'sold');
    case 'expire': {
      if (s.stage !== 'listing' || !s.listingStartedAt || !s.terms) return { ok: false, error: 'not_allowed' };
      const end = new Date(s.listingStartedAt).getTime() + s.terms.listingDays * DAY;
      if (now.getTime() < end) return { ok: false, error: 'not_yet_due' };
      return ok({ stage: 'expired' }, 'listing_expired');
    }
    case 'claim':
    case 'decline_claim':
    case 'lapse': {
      if (s.stage !== 'expired' || !s.listingStartedAt || !s.terms) return { ok: false, error: 'not_allowed' };
      const claimEnd = new Date(s.listingStartedAt).getTime() + (s.terms.listingDays + s.terms.claimDays) * DAY;
      if (a.type === 'lapse') return now.getTime() > claimEnd ? ok({ stage: 'lapsed' }, 'claim_lapsed') : { ok: false, error: 'not_yet_due' };
      if (now.getTime() > claimEnd) return { ok: false, error: 'claim_expired' };
      return a.type === 'claim' ? ok({ stage: 'guarantee' }, 'guarantee_claimed') : ok({ stage: 'closed' }, 'guarantee_declined');
    }
    case 'stop':
      return ok({ stage: 'stopped' }, 'stopped');
  }
}

/** 提示から出品条件を作る（担当者が出品価格などを変えて再提示できる） */
export function termsFromOffer(o: OfferSnapshot, cfg: JourneyConfig, override?: { listPrice?: number; prefecture?: string | null }): ListingTerms {
  const list = override?.listPrice && override.listPrice > 0 ? Math.round(override.listPrice) : o.listPrice;
  const soldCosts = list === o.listPrice ? o.soldCosts : costs(cfg, 'sold', list, override?.prefecture);
  const netIfSold = list - sum(soldCosts);
  const steps = cfg.priceSteps.filter((p) => p.percent > 0);
  return {
    listPrice: list, listingDays: o.listingDays, soldCosts, netIfSold, diffVsBuy: netIfSold - o.buyPrice,
    guaranteePrice: o.guaranteePrice, netIfGuarantee: o.netIfGuarantee, claimDays: o.claimDays, priceSteps: steps,
    conditions: o.conditions,
    care: [
      '出品中も、お車はお客様のお手元で保管いただけます（引き取りは成約後）。',
      `出品中に乗る場合は、走行距離を${MAX_KM_DURING_LISTING.toLocaleString('ja-JP')}kmまでにしてください。任意保険は継続してください。`,
      '見学・試乗のご希望は担当者が日程を調整し、お客様の了承なしに進めません。鍵と書類は成約まで預かりません。',
      '成約は、価格と条件にお客様が同意してからです。お客様の同意なしに成約しません。',
      '途中でやめる場合・他で売れた場合は、マイページか担当者にお知らせください。費用はかかりません（その時点で買取保証は終了します）。',
    ],
    basis: [
      `出品価格 ${yen(list)} − 売れたときの費用 ${yen(sum(soldCosts))} ＝ 手元残額（見込み）${yen(netIfSold)}`,
      `今すぐ買取 ${yen(o.buyPrice)} との差額 ${netIfSold - o.buyPrice >= 0 ? '+' : ''}${yen(netIfSold - o.buyPrice)}`,
      ...steps.map((p) => `出品から${p.afterDays}日で売れていなければ、${p.percent}%値下げをご相談します（${yen(round1000(list * (1 - p.percent / 100)))}）`),
      `出品期間 ${o.listingDays}日で売れなければ、買取保証額 ${yen(o.guaranteePrice)}（手元残額の見込み ${yen(o.netIfGuarantee)}）で買い取ります（期限後${o.claimDays}日以内にお選びください）`,
    ],
    termsVersion: cfg.termsVersion,
  };
}

// ── 写真のチェックリスト ───────────────────────────────────────────────

export type JourneyPhoto = {
  url: string;
  caption: string | null;
  /** だれが登録したか：customer＝お客様、staff＝担当者の代理登録、appraisal＝査定のときに受け取った分 */
  source: 'customer' | 'staff' | 'appraisal';
  /** 公開前の確認 */
  review: 'pending' | 'approved' | 'rejected';
  at: string;
};

/** 出品に必要な写真（傷・気になる箇所は「あれば」なので必須にしない） */
export const REQUIRED_PHOTOS = PHOTO_GUIDE.map((g) => g.label).filter((l) => l !== '傷・気になる箇所');

export function photoChecklist(photos: JourneyPhoto[]): { missing: string[]; pendingReview: number; ready: boolean } {
  const usable = photos.filter((p) => p.review !== 'rejected');
  const missing = REQUIRED_PHOTOS.filter((l) => !usable.some((p) => p.caption === l));
  const pendingReview = usable.filter((p) => p.review === 'pending').length;
  return { missing, pendingReview, ready: missing.length === 0 && pendingReview === 0 };
}

// ── リマインダー（冪等キー・停止条件）──────────────────────────────────

export type DueReminder = { tpl: ReminderTemplate; key: string; dueAt: string; skipped: string[] };

/**
 * いま送るリマインダー（最大1件）。期限を過ぎて溜まった古いものは送らずに skipped として記録する（まとめて何通も送らない）。
 * キーは出品開始日時を含めるので、同じ出品で同じリマインダーは1回だけ。出品中・期限到来以外の状態では何も送らない。
 */
export function dueReminder(
  j: { id: string; stage: Stage; listingStartedAt: string | null; listingDays: number },
  tpls: ReminderTemplate[], sentKeys: Set<string>, now: Date,
): DueReminder | null {
  if (!j.listingStartedAt || !['listing', 'expired'].includes(j.stage)) return null;
  const start = new Date(j.listingStartedAt).getTime();
  const end = start + j.listingDays * DAY;
  const keyOf = (t: ReminderTemplate) => `sj:${j.id}:remind:${t.key}:${j.listingStartedAt}`;
  const due = tpls
    .map((t) => ({ t, at: (t.from === 'start' ? start : end) + t.days * DAY }))
    .filter((x) => x.at <= now.getTime() && !sentKeys.has(keyOf(x.t)))
    // 出品中の状態のときは「期限到来」は送らない（expire が先）
    .filter((x) => j.stage === 'expired' || !(x.t.from === 'end' && x.t.days >= 0))
    .sort((a, b) => a.at - b.at);
  if (!due.length) return null;
  const last = due[due.length - 1];
  return { tpl: last.t, key: keyOf(last.t), dueAt: new Date(last.at).toISOString(), skipped: due.slice(0, -1).map((x) => keyOf(x.t)) };
}

export function fillTemplate(s: string, v: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (_, k: string) => (v[k] === undefined ? '' : String(v[k])));
}

// ── お客様向けのリンク（期限付き・使い捨て）──────────────────────────────

/** マイページの案件へのリンク用トークン。署名つき・期限つき。使い捨ては service 側で jti を記録して判定 */
export function signLink(appraisalId: string, secret: string, expiresAt: Date, jti: string): string {
  const body = `${appraisalId}.${Math.floor(expiresAt.getTime() / 1000)}.${jti}`;
  const sig = createHmac('sha256', secret).update(body).digest('base64url').slice(0, 32);
  return `${Buffer.from(body).toString('base64url')}.${sig}`;
}

export function verifyLink(token: string, appraisalId: string, secret: string, now: Date): { ok: true; jti: string } | { ok: false; error: 'bad' | 'expired' | 'other_case' } {
  const [b, sig] = String(token).split('.');
  if (!b || !sig) return { ok: false, error: 'bad' };
  let body: string;
  try { body = Buffer.from(b, 'base64url').toString(); } catch { return { ok: false, error: 'bad' }; }
  const expect = createHmac('sha256', secret).update(body).digest('base64url').slice(0, 32);
  const x = Buffer.from(sig); const y = Buffer.from(expect);
  if (x.length !== y.length || !timingSafeEqual(x, y)) return { ok: false, error: 'bad' };
  const [id, exp, jti] = body.split('.');
  if (!jti || !Number.isFinite(Number(exp))) return { ok: false, error: 'bad' };
  if (id !== appraisalId) return { ok: false, error: 'other_case' };
  if (now.getTime() / 1000 > Number(exp)) return { ok: false, error: 'expired' };
  return { ok: true, jti };
}

// ── 案件を見られる人 ─────────────────────────────────────────────────

/**
 * お客様が案件を見られる・操作できるか。本人（user_id 一致）か担当者だけ。
 * user_id が無い案件（ログインせずに申し込んだ）は、有効なリンクで本人のアカウントに紐づけるまで見られない。
 */
export function canAccess(a: { user_id: string | null }, viewer: { id: string; isAdmin: boolean } | null): boolean {
  if (!viewer) return false;
  if (viewer.isAdmin) return true;
  return !!a.user_id && a.user_id === viewer.id;
}

/** ログインせずに申し込んだ案件を、リンク（またはメール一致）で本人のアカウントに紐づけてよいか */
export function canClaim(a: { user_id: string | null; contact_email: string | null }, viewer: { id: string; email: string | null }, tokenOk: boolean): boolean {
  if (a.user_id) return a.user_id === viewer.id; // すでに本人 → そのまま。他人の案件 → 不可
  if (tokenOk) return true;
  const e = (v: string | null) => String(v ?? '').trim().toLowerCase();
  return !!a.contact_email && !!viewer.email && e(a.contact_email) === e(viewer.email);
}

// ── 次は買いたい ─────────────────────────────────────────────────────

export type BuyIntent = {
  maker: string; model: string; budgetMax: number | null;
  timing: 'now' | 'within3m' | 'after_sale' | 'undecided';
  loanPrecheck: boolean; notifyConsent: boolean; note: string | null;
};

export const TIMING_LABEL: Record<BuyIntent['timing'], string> = {
  now: 'すぐに（先に次の車が必要）', within3m: '3か月以内', after_sale: '今の車が売れてから', undecided: '未定',
};

export function parseBuyIntent(f: Record<string, unknown>): BuyIntent | null {
  const s = (k: string, n = 60) => String(f[k] ?? '').trim().slice(0, n);
  const budget = yenOf(f.budget) ?? 0;
  const timing = (['now', 'within3m', 'after_sale', 'undecided'] as const).find((t) => t === f.timing) ?? 'undecided';
  const it: BuyIntent = {
    maker: s('maker'), model: s('model'), budgetMax: Number.isFinite(budget) && budget > 0 ? budget : null,
    timing, loanPrecheck: f.loan === 'on' || f.loan === true, notifyConsent: f.notify === 'on' || f.notify === true, note: s('note', 500) || null,
  };
  if (!it.maker && !it.model && !it.budgetMax) return null;
  return it;
}

/** 既存の「保存した検索」（新着通知つき）の条件に変換する */
export function savedSearchParams(it: BuyIntent): Record<string, string> {
  const p: Record<string, string> = {};
  if (it.maker) p.maker = it.maker;
  if (it.model) p.model = it.model;
  if (it.budgetMax) {
    const i = PRICE_RANGES.findIndex((r) => r.max !== undefined && it.budgetMax! <= r.max);
    if (i > 0) p.price = String(i);
  }
  return p;
}
