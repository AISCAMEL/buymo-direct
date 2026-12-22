// 査定提示〜出品〜買取保証〜次は買いたい：DB と送信をつなぐ処理。
// - 案件は appraisal_requests.id を正とする（LINE・メール・マイページのどこから来ても同じ案件・同じアカウントにまとまる）
// - 選択・合意はマイページ（ログイン済みの本人）で確定する。メール返信の自動解釈はしない
// - 状態の更新は rev による楽観ロック（同時に2回押しても1回だけ通る）
// - お知らせは dedupe_key で1回だけ。失敗は申込の一元管理と同じ audit_logs に残し、cron と管理画面から再送する
import { randomUUID } from 'crypto';
import { journeyConfig, type JourneyConfig } from '@/lib/seller-journey/config';
import {
  buildOffer, step, termsFromOffer, dueReminder, fillTemplate, signLink, verifyLink, canAccess, canClaim,
  photoChecklist, deadlines, daysLeft, savedSearchParams, TIMING_LABEL,
  type Action, type BuyIntent, type Choice, type JourneyPhoto, type JourneyState, type ListingTerms, type OfferSnapshot, type Rejection, type Stage,
} from '@/lib/seller-journey/core';
import {
  offerMessage, choiceMessage, termsMessage, stageMessage, buyNextInvite, opsMessage, toHtml, jstDate, type Msg,
} from '@/lib/seller-journey/messages';
import type { SendResult } from '@/lib/leads/transport';
import type { Job, LeadStatus } from '@/lib/leads/types';

export type Appraisal = {
  id: string; user_id: string | null; contact_email: string | null; contact_name: string | null;
  maker: string; model: string; year: number; prefecture: string | null; photos?: unknown;
};

export type JourneyRow = {
  id: string; appraisal_id: string; user_id: string | null; pilot: boolean; stage: Stage; rev: number;
  offer_version: number | null; offer: OfferSnapshot | null; choice: Choice | null; choice_at: string | null;
  terms: (ListingTerms & { version: number }) | null; agreed_version: number | null; agreed_at: string | null;
  listing_id: string | null; listing_started_at: string | null; photos: JourneyPhoto[]; used_tokens: string[];
  stats: { views?: number; inquiries?: number; offers?: number }; next_contact_at: string | null; assignee: string | null;
  consent: Record<string, string>; buy_intent: BuyIntent | null; buy_search_id: string | null; created_at: string; updated_at: string;
};

export interface JourneyRepo {
  ready(): Promise<boolean>;
  getAppraisal(id: string): Promise<Appraisal | null>;
  /** user_id が空のときだけ紐づける（他人の案件を上書きしない） */
  attachUser(appraisalId: string, userId: string): Promise<boolean>;
  /** 既存の画面（/dashboard/appraisal・/status・管理画面）と食い違わないように、提示・選択を appraisal_requests にも写す */
  mirrorAppraisal(appraisalId: string, patch: Record<string, unknown>): Promise<void>;
  getJourney(appraisalId: string): Promise<JourneyRow | null>;
  getJourneyById(id: string): Promise<JourneyRow | null>;
  createJourney(row: Partial<JourneyRow> & { appraisal_id: string }): Promise<JourneyRow | null>;
  /** rev が一致したときだけ更新（false＝ほかの操作が先に通った） */
  updateJourney(id: string, rev: number, patch: Partial<JourneyRow>): Promise<boolean>;
  addOffer(appraisalId: string, snapshot: OfferSnapshot, by: string | null): Promise<number>;
  addEvent(journeyId: string, type: string, actor: 'customer' | 'staff' | 'system', actorId: string | null, payload?: Record<string, unknown>): Promise<void>;
  /** 送信の権利を取る（すでにあれば false＝送らない） */
  claimNotice(key: string, journeyId: string, channel: string): Promise<boolean>;
  markNotice(key: string, status: 'sent' | 'failed' | 'skipped', error?: string | null): Promise<void>;
  noticeKeys(journeyId: string): Promise<Set<string>>;
  activeJourneys(stages: Stage[]): Promise<JourneyRow[]>;
  saveSearch(userId: string, name: string, params: Record<string, string>): Promise<string | null>;
  userEmail(userId: string): Promise<string | null>;
}

export type Notifier = {
  email(to: string, subject: string, html: string): Promise<SendResult>;
  line(userId: string, text: string): Promise<SendResult>;
  opsEmail(): string | null;
  site(): string;
  /** 送信失敗の記録（申込の一元管理の audit_logs）→ cron・管理画面から再送 */
  failed(job: Pick<Job, 'kind' | 'dedupe_key' | 'payload' | 'attempts' | 'last_error'>): Promise<void>;
  /** 申込の一元管理の状態（後追いメールの停止など） */
  syncStatus?(appraisalId: string, status: LeadStatus): Promise<void>;
  /** マイページのお知らせ（LINE には送らない：LINE は上の line で1回だけ） */
  inbox?(userId: string, title: string, body: string, link: string): Promise<void>;
};

export type Ctx = { repo: JourneyRepo; notify: Notifier; now: () => Date; cfg?: JourneyConfig; secret: string };
export type Viewer = { id: string; isAdmin: boolean; email?: string | null };
export type Result<T = undefined> = { ok: true; value?: T } | { ok: false; error: Rejection | 'not_found' | 'forbidden' | 'not_ready' | 'conflict' | 'invalid' | 'disabled' | 'photos_missing' | string };

const cfgOf = (c: Ctx) => c.cfg ?? journeyConfig();
const carOf = (a: Appraisal) => `${a.year}年 ${a.maker} ${a.model}`;

export function stateOf(j: JourneyRow): JourneyState {
  return { stage: j.stage, offer: j.offer, terms: j.terms, agreedVersion: j.agreed_version, listingStartedAt: j.listing_started_at };
}

/** お客様がこの案件の新しい流れを見られるか（機能フラグ） */
export function visibleToCustomer(j: Pick<JourneyRow, 'pilot'> | null, cfg: JourneyConfig): boolean {
  if (!j || cfg.mode === 'off') return false;
  return cfg.mode === 'on' || j.pilot;
}

// ── 送信（1回だけ・失敗は記録して再送）──────────────────────────────

/** マイページの案件へのリンク（ログインせずに申し込んだ方は、このリンクで本人のアカウントに紐づく） */
export function caseLink(c: Ctx, appraisalId: string): string {
  const jti = randomUUID().slice(0, 12);
  const t = signLink(appraisalId, c.secret, new Date(c.now().getTime() + 14 * 86_400_000), jti);
  return `${c.notify.site()}/dashboard/appraisal/${appraisalId}?t=${encodeURIComponent(t)}`;
}

async function sendOnce(c: Ctx, j: JourneyRow, a: Appraisal, key: string, msg: Msg, opts: { ops?: Msg } = {}): Promise<{ sent: string[]; skipped: string[] }> {
  const out = { sent: [] as string[], skipped: [] as string[] };
  const email = a.contact_email ?? (j.user_id ? await c.repo.userEmail(j.user_id) : null);
  const targets: { ch: string; run: () => Promise<SendResult>; job: Pick<Job, 'kind' | 'payload'> }[] = [];
  if (email && !/@line\.noreply\.buymo\.me$/i.test(email)) {
    const html = toHtml(msg);
    targets.push({ ch: 'email', run: () => c.notify.email(email, msg.title, html), job: { kind: 'notify_email', payload: { to: email, subject: msg.title, html } } });
  }
  if (j.user_id) {
    const uid = j.user_id; const text = `${msg.title}\n\n${msg.text}`;
    targets.push({ ch: 'line', run: () => c.notify.line(uid, text), job: { kind: 'notify_line', payload: { userId: uid, text } } });
  }
  const ops = c.notify.opsEmail();
  if (opts.ops && ops) {
    const html = toHtml(opts.ops);
    targets.push({ ch: 'ops', run: () => c.notify.email(ops, opts.ops!.title, html), job: { kind: 'notify_email', payload: { to: ops, subject: opts.ops.title, html } } });
  }
  for (const t of targets) {
    const k = `${key}:${t.ch}`;
    if (!(await c.repo.claimNotice(k, j.id, t.ch))) continue; // 送信済み（または送信中）→ 送らない
    let r: SendResult;
    try { r = await t.run(); } catch (e) { r = { ok: false, error: e instanceof Error ? e.message : String(e) }; }
    if (r.ok) { await c.repo.markNotice(k, 'sent'); out.sent.push(t.ch); continue; }
    if (r.skipped) { await c.repo.markNotice(k, 'skipped', r.error); out.skipped.push(t.ch); continue; }
    await c.repo.markNotice(k, 'failed', r.error);
    await c.notify.failed({ ...t.job, dedupe_key: k, attempts: 1, last_error: r.error ?? 'error' });
  }
  // マイページのお知らせにも1回だけ残す（送り先が1つも無くても、この印で同じお知らせを繰り返さない）
  if (await c.repo.claimNotice(`${key}:site`, j.id, 'site')) {
    if (j.user_id && c.notify.inbox) { try { await c.notify.inbox(j.user_id, msg.title.replace(/^【BUYMO】/, ''), msg.text.split('\n\n')[0].slice(0, 400), `/dashboard/appraisal/${a.id}`); } catch { /* お知らせ失敗は無視 */ } }
    await c.repo.markNotice(`${key}:site`, 'sent');
  }
  return out;
}

// ── 状態を進める（共通）───────────────────────────────────────────────

async function apply(c: Ctx, j: JourneyRow, action: Action, actor: 'customer' | 'staff' | 'system', actorId: string | null, extra: Partial<JourneyRow> = {}, payload: Record<string, unknown> = {}): Promise<Result<JourneyRow>> {
  const r = step(stateOf(j), action, c.now());
  if (!r.ok) return { ok: false, error: r.error };
  const patch: Partial<JourneyRow> = {
    stage: r.next.stage, terms: r.next.terms, agreed_version: r.next.agreedVersion, listing_started_at: r.next.listingStartedAt, ...extra,
  };
  if (!(await c.repo.updateJourney(j.id, j.rev, patch))) return { ok: false, error: 'conflict' };
  await c.repo.addEvent(j.id, r.event, actor, actorId, payload);
  return { ok: true, value: { ...j, ...patch, rev: j.rev + 1 } };
}

async function load(c: Ctx, appraisalId: string, viewer: Viewer | null): Promise<{ a: Appraisal; j: JourneyRow | null } | { error: 'not_found' | 'forbidden' | 'not_ready' }> {
  if (!(await c.repo.ready())) return { error: 'not_ready' };
  const a = await c.repo.getAppraisal(appraisalId);
  if (!a) return { error: 'not_found' };
  if (viewer && !canAccess(a, viewer)) return { error: 'forbidden' };
  return { a, j: await c.repo.getJourney(appraisalId) };
}

// ── 担当者：3つの金額を提示 ───────────────────────────────────────────

export async function presentOffer(c: Ctx, staff: Viewer, input: { appraisalId: string; buyPrice: number; listPrice: number; guaranteePrice: number; pilot?: boolean }): Promise<Result<JourneyRow>> {
  if (!staff.isAdmin) return { ok: false, error: 'forbidden' };
  const cfg = cfgOf(c);
  if (cfg.mode === 'off') return { ok: false, error: 'disabled' };
  const l = await load(c, input.appraisalId, null);
  if ('error' in l) return { ok: false, error: l.error };
  const now = c.now();
  const b = buildOffer({ ...input, prefecture: l.a.prefecture }, cfg, now);
  if (!b.ok) return { ok: false, error: b.error };
  let j = l.j;
  if (j) {
    const r = await apply(c, j, { type: 'reoffer' }, 'staff', staff.id);
    if (!r.ok) return r;
    j = r.value!;
  } else {
    j = await c.repo.createJourney({ appraisal_id: l.a.id, user_id: l.a.user_id, pilot: input.pilot ?? true, stage: 'offered' });
    if (!j) return { ok: false, error: 'conflict' };
  }
  const version = await c.repo.addOffer(l.a.id, b.offer, staff.id);
  if (!(await c.repo.updateJourney(j.id, j.rev, { offer: b.offer, offer_version: version, choice: null, choice_at: null }))) return { ok: false, error: 'conflict' };
  j = { ...j, offer: b.offer, offer_version: version, choice: null, choice_at: null, rev: j.rev + 1 };
  await c.repo.addEvent(j.id, `offer:v${version}`, 'staff', staff.id, { buy: b.offer.buyPrice, list: b.offer.listPrice, guarantee: b.offer.guaranteePrice, validUntil: b.offer.validUntil });
  // 既存の画面（マイページの一覧・/status・案件の状態）とそろえる
  await c.repo.mirrorAppraisal(l.a.id, {
    price_low: b.offer.buyPrice, price_high: b.offer.buyPrice, hq_direct: b.offer.listPrice, hq_market: b.offer.listPrice,
    hq_guarantee: b.offer.guaranteePrice, status: 'completed', completed_at: now.toISOString(), quoted_at: now.toISOString(), customer_choice: null, chosen_at: null,
  });
  await c.notify.syncStatus?.(l.a.id, 'quoted');
  if (visibleToCustomer(j, cfg)) await sendOnce(c, j, l.a, `sj:${j.id}:offer:v${version}`, offerMessage(carOf(l.a), b.offer, caseLink(c, l.a.id)));
  return { ok: true, value: j };
}

// ── お客様：選ぶ ───────────────────────────────────────────────────

const CHOICE_STATUS: Partial<Record<Choice, LeadStatus>> = { buy_now: 'won', decline: 'lost', challenge: 'won' };
const CHOICE_LABEL: Record<Choice, string> = { challenge: 'チャレンジする（出品）', buy_now: '今すぐ買取', consult: '相談したい', decline: '見送る' };

export async function choose(c: Ctx, viewer: Viewer, appraisalId: string, choice: Choice): Promise<Result<JourneyRow>> {
  const l = await load(c, appraisalId, viewer);
  if ('error' in l) return { ok: false, error: l.error };
  if (!l.j || !visibleToCustomer(l.j, cfgOf(c))) return { ok: false, error: 'not_found' };
  const now = c.now();
  const r = await apply(c, l.j, { type: 'choose', choice }, viewer.isAdmin ? 'staff' : 'customer', viewer.id, { choice, choice_at: now.toISOString() }, { choice, offerVersion: l.j.offer_version });
  if (!r.ok) return r;
  const j = r.value!;
  // 既存の画面との整合（すぐ買取を選んだ印）
  if (choice === 'buy_now') await c.repo.mirrorAppraisal(appraisalId, { customer_choice: 'buyback', chosen_at: now.toISOString() });
  if (choice === 'challenge') await c.repo.mirrorAppraisal(appraisalId, { customer_choice: 'direct', chosen_at: now.toISOString() });
  const st = CHOICE_STATUS[choice];
  if (st) await c.notify.syncStatus?.(appraisalId, st);
  const car = carOf(l.a);
  await sendOnce(c, j, l.a, `sj:${j.id}:choose:v${j.offer_version}`, choiceMessage(car, choice, caseLink(c, appraisalId)), {
    ops: opsMessage(`お客様が「${CHOICE_LABEL[choice]}」を選択`, car, appraisalId, `${c.notify.site()}/admin/seller-journeys/${appraisalId}`, [`選択日時：${now.toISOString()}`]),
  });
  return { ok: true, value: j };
}

// ── 写真 ────────────────────────────────────────────────────────────

export async function addPhoto(c: Ctx, viewer: Viewer, appraisalId: string, p: { url: string; caption: string | null }): Promise<Result<JourneyRow>> {
  const l = await load(c, appraisalId, viewer);
  if ('error' in l) return { ok: false, error: l.error };
  if (!l.j || !['photos', 'terms', 'agreed'].includes(l.j.stage)) return { ok: false, error: 'not_allowed' };
  if (!/^https:\/\//.test(p.url)) return { ok: false, error: 'invalid' };
  const photo: JourneyPhoto = { url: p.url, caption: p.caption, source: viewer.isAdmin ? 'staff' : 'customer', review: 'pending', at: c.now().toISOString() };
  const patch: Partial<JourneyRow> = { photos: [...l.j.photos, photo] };
  if (!(await c.repo.updateJourney(l.j.id, l.j.rev, patch))) return { ok: false, error: 'conflict' };
  await c.repo.addEvent(l.j.id, 'photo_added', viewer.isAdmin ? 'staff' : 'customer', viewer.id, { caption: p.caption, source: photo.source });
  return { ok: true, value: { ...l.j, ...patch, rev: l.j.rev + 1 } };
}

/** 担当者：査定のときに受け取った写真を、出品用の候補として取り込む（車検証など公開しない写真は除く） */
export async function importAppraisalPhotos(c: Ctx, staff: Viewer, appraisalId: string, privateCaptions: Set<string>): Promise<Result<number>> {
  if (!staff.isAdmin) return { ok: false, error: 'forbidden' };
  const l = await load(c, appraisalId, null);
  if ('error' in l) return { ok: false, error: l.error };
  if (!l.j) return { ok: false, error: 'not_found' };
  const src = Array.isArray(l.a.photos) ? (l.a.photos as { url?: string; caption?: string | null }[]) : [];
  const have = new Set(l.j.photos.map((p) => p.url));
  const add: JourneyPhoto[] = src
    .filter((p) => typeof p.url === 'string' && /^https:\/\//.test(p.url) && !privateCaptions.has(p.caption ?? '') && !have.has(p.url))
    .map((p) => ({ url: p.url!, caption: p.caption ?? null, source: 'appraisal', review: 'pending', at: c.now().toISOString() }));
  if (!add.length) return { ok: true, value: 0 };
  if (!(await c.repo.updateJourney(l.j.id, l.j.rev, { photos: [...l.j.photos, ...add] }))) return { ok: false, error: 'conflict' };
  await c.repo.addEvent(l.j.id, 'photos_imported', 'staff', staff.id, { count: add.length });
  return { ok: true, value: add.length };
}

export async function reviewPhoto(c: Ctx, staff: Viewer, appraisalId: string, url: string, review: 'approved' | 'rejected', caption?: string | null): Promise<Result> {
  if (!staff.isAdmin) return { ok: false, error: 'forbidden' };
  const l = await load(c, appraisalId, null);
  if ('error' in l || !l.j) return { ok: false, error: 'not_found' };
  const photos = l.j.photos.map((p) => (p.url === url ? { ...p, review, caption: caption === undefined ? p.caption : caption } : p));
  if (!(await c.repo.updateJourney(l.j.id, l.j.rev, { photos }))) return { ok: false, error: 'conflict' };
  await c.repo.addEvent(l.j.id, `photo_${review}`, 'staff', staff.id, { caption: caption ?? null });
  return { ok: true };
}

// ── 出品条件の提示・合意・出品 ─────────────────────────────────────────

export async function presentTerms(c: Ctx, staff: Viewer, appraisalId: string, listPrice?: number): Promise<Result<JourneyRow>> {
  if (!staff.isAdmin) return { ok: false, error: 'forbidden' };
  const l = await load(c, appraisalId, null);
  if ('error' in l || !l.j?.offer) return { ok: false, error: 'not_found' };
  // 写真がそろい、担当者の確認が済むまで出品条件を出さない（出品中の条件変更は除く）
  if (l.j.stage === 'photos' && !photoChecklist(l.j.photos).ready) return { ok: false, error: 'photos_missing' };
  const cfg = cfgOf(c);
  const terms = termsFromOffer(l.j.offer, cfg, { listPrice, prefecture: l.a.prefecture });
  const relisting = l.j.stage === 'listing' || !!l.j.agreed_version;
  const r = await apply(c, l.j, { type: 'present_terms', terms }, 'staff', staff.id, {}, { listPrice: terms.listPrice, netIfSold: terms.netIfSold, termsVersion: terms.termsVersion });
  if (!r.ok) return r;
  const j = r.value!;
  await sendOnce(c, j, l.a, `sj:${j.id}:terms:v${j.terms!.version}`, termsMessage(carOf(l.a), j.terms!, caseLink(c, appraisalId), relisting));
  return { ok: true, value: j };
}

export async function agree(c: Ctx, viewer: Viewer, appraisalId: string, version: number): Promise<Result<JourneyRow>> {
  if (viewer.isAdmin) return { ok: false, error: 'forbidden' }; // 合意はお客様ご本人だけ（担当者が代わりに押さない）
  const l = await load(c, appraisalId, viewer);
  if ('error' in l) return { ok: false, error: l.error };
  if (!l.j) return { ok: false, error: 'not_found' };
  const now = c.now().toISOString();
  const r = await apply(c, l.j, { type: 'agree', version }, 'customer', viewer.id, { agreed_at: now }, { version, terms: l.j.terms, at: now });
  if (!r.ok) return r;
  const car = carOf(l.a);
  await sendOnce(c, r.value!, l.a, `sj:${l.j.id}:agree:v${version}`, { title: '【BUYMO】出品条件へのご同意を受け付けました', text: `${car}の出品条件（第${version}版）へのご同意を受け付けました（${jstDate(now)}）。担当者が出品の準備を進めます。` }, {
    ops: opsMessage('お客様が出品条件に同意', car, appraisalId, `${c.notify.site()}/admin/seller-journeys/${appraisalId}`, [`条件の版：${version}`]),
  });
  return r;
}

export async function startListing(c: Ctx, staff: Viewer, appraisalId: string, listingId: string | null): Promise<Result<JourneyRow>> {
  if (!staff.isAdmin) return { ok: false, error: 'forbidden' };
  const l = await load(c, appraisalId, null);
  if ('error' in l || !l.j) return { ok: false, error: 'not_found' };
  const r = await apply(c, l.j, { type: 'start_listing' }, 'staff', staff.id, { listing_id: listingId }, { listingId });
  if (!r.ok) return r;
  const j = r.value!;
  const d = deadlines(j.offer!, j.listing_started_at);
  await c.repo.updateJourney(j.id, j.rev, { next_contact_at: new Date(c.now().getTime() + 86_400_000).toISOString() });
  j.rev += 1;
  await sendOnce(c, j, l.a, `sj:${j.id}:stage:listing:${j.listing_started_at}`, stageMessage(carOf(l.a), 'listing', caseLink(c, appraisalId), `出品期限は${jstDate(d.listingUntil!)}です。`));
  return { ok: true, value: j };
}

export async function markSold(c: Ctx, staff: Viewer, appraisalId: string): Promise<Result<JourneyRow>> {
  return stageAction(c, staff, appraisalId, { type: 'sold' }, 'staff', 'won');
}

export async function stop(c: Ctx, viewer: Viewer, appraisalId: string, reason: string): Promise<Result<JourneyRow>> {
  return stageAction(c, viewer, appraisalId, { type: 'stop' }, viewer.isAdmin ? 'staff' : 'customer', 'closed', { reason: reason.slice(0, 200) });
}

export async function claimGuarantee(c: Ctx, viewer: Viewer, appraisalId: string, use: boolean): Promise<Result<JourneyRow>> {
  if (viewer.isAdmin) return { ok: false, error: 'forbidden' };
  return stageAction(c, viewer, appraisalId, { type: use ? 'claim' : 'decline_claim' }, 'customer', use ? 'won' : 'lost');
}

async function stageAction(c: Ctx, viewer: Viewer, appraisalId: string, action: Action, actor: 'customer' | 'staff', status: LeadStatus, payload: Record<string, unknown> = {}): Promise<Result<JourneyRow>> {
  if (actor === 'staff' && !viewer.isAdmin) return { ok: false, error: 'forbidden' };
  const l = await load(c, appraisalId, viewer);
  if ('error' in l) return { ok: false, error: l.error };
  if (!l.j) return { ok: false, error: 'not_found' };
  const r = await apply(c, l.j, action, actor, viewer.id, { next_contact_at: null }, payload);
  if (!r.ok) return r;
  const j = r.value!;
  await c.notify.syncStatus?.(appraisalId, status);
  const car = carOf(l.a);
  const showBuy = ['sold', 'guarantee'].includes(j.stage);
  await sendOnce(c, j, l.a, `sj:${j.id}:stage:${j.stage}`, stageMessage(car, j.stage, caseLink(c, appraisalId)), {
    ops: opsMessage(`状態が「${j.stage}」になりました`, car, appraisalId, `${c.notify.site()}/admin/seller-journeys/${appraisalId}`),
  });
  if (showBuy) await sendOnce(c, j, l.a, `sj:${j.id}:buy_invite`, buyNextInvite(car, `${caseLink(c, appraisalId)}#buy`));
  return { ok: true, value: j };
}

// ── 担当者：次回連絡日・進捗 ──────────────────────────────────────────

export async function updateCare(c: Ctx, staff: Viewer, appraisalId: string, p: { nextContactAt?: string | null; stats?: JourneyRow['stats']; assignee?: string | null }): Promise<Result> {
  if (!staff.isAdmin) return { ok: false, error: 'forbidden' };
  const l = await load(c, appraisalId, null);
  if ('error' in l || !l.j) return { ok: false, error: 'not_found' };
  const patch: Partial<JourneyRow> = {};
  if (p.nextContactAt !== undefined) patch.next_contact_at = p.nextContactAt;
  if (p.stats) patch.stats = { ...l.j.stats, ...p.stats };
  if (p.assignee !== undefined) patch.assignee = p.assignee;
  if (!(await c.repo.updateJourney(l.j.id, l.j.rev, patch))) return { ok: false, error: 'conflict' };
  await c.repo.addEvent(l.j.id, 'care_updated', 'staff', staff.id, p as Record<string, unknown>);
  return { ok: true };
}

// ── 定期処理（期限・リマインダー）──────────────────────────────────────

export async function tick(c: Ctx, only?: { appraisalId: string }, since?: Date): Promise<{ expired: number; lapsed: number; reminded: number; skipped: number; held: number }> {
  const out = { expired: 0, lapsed: 0, reminded: 0, skipped: 0, held: 0 };
  if (!(await c.repo.ready())) return out;
  const cfg = cfgOf(c);
  // since（定期処理を動かし始めた日時）より前に期限・案内の日が来ていた分は、自動では動かさない（担当者が個別に対応）
  const old = (at: string | null | undefined) => !!since && !!at && Date.parse(at) < since.getTime();
  const now = c.now();
  for (let j of await c.repo.activeJourneys(['listing', 'expired'])) {
    if (only && j.appraisal_id !== only.appraisalId) continue; // 社内テストは自分の案件だけ
    const a = await c.repo.getAppraisal(j.appraisal_id);
    if (!a) continue;
    if (j.offer) {
      const limit = deadlines(j.offer, j.listing_started_at);
      if (old(j.stage === 'listing' ? limit.listingUntil : limit.claimUntil)) { out.held++; continue; }
    }
    const sys: Viewer = { id: 'system', isAdmin: true };
    // 期限到来 → 選択待ちへ／保証の選択期限切れ
    if (j.stage === 'listing' && step(stateOf(j), { type: 'expire' }, now).ok) {
      const r = await apply(c, j, { type: 'expire' }, 'system', null, { next_contact_at: now.toISOString() });
      if (r.ok) { j = r.value!; out.expired++; }
    } else if (j.stage === 'expired' && step(stateOf(j), { type: 'lapse' }, now).ok) {
      const r = await stageActionSystem(c, j, a, { type: 'lapse' });
      if (r) out.lapsed++;
      continue;
    }
    if (!visibleToCustomer(j, cfg) || !j.terms) continue;
    const sent = await c.repo.noticeKeys(j.id);
    const due = dueReminder({ id: j.id, stage: j.stage, listingStartedAt: j.listing_started_at, listingDays: j.terms.listingDays }, cfg.reminders, new Set([...sent].map((k) => k.replace(/:(email|line|ops|site)$/, ''))), now);
    if (!due) continue;
    if (old(due.dueAt)) { out.held++; continue; }
    for (const k of due.skipped) { if (await c.repo.claimNotice(`${k}:site`, j.id, 'site')) { await c.repo.markNotice(`${k}:site`, 'skipped', 'まとめて届かないよう、遅れた分は送らない'); out.skipped++; } }
    const d = deadlines(j.offer!, j.listing_started_at);
    const vars = {
      car: carOf(a), listPrice: `${j.terms.listPrice.toLocaleString('ja-JP')}円`, until: d.listingUntil ? jstDate(d.listingUntil) : '',
      claimUntil: d.claimUntil ? jstDate(d.claimUntil) : '', daysLeft: d.listingUntil ? Math.max(0, daysLeft(d.listingUntil, now)) : 0,
      views: j.stats.views ?? 0, inquiries: j.stats.inquiries ?? 0, offers: j.stats.offers ?? 0,
    };
    const link = caseLink(c, a.id);
    await sendOnce(c, j, a, due.key, { title: `【BUYMO】${due.tpl.title}`, text: `${fillTemplate(due.tpl.body, vars)}\n${link}` }, {
      ops: opsMessage(`リマインダー「${due.tpl.title}」を送信（担当者は${due.tpl.staffDueDays}日以内にご連絡を）`, vars.car, a.id, `${c.notify.site()}/admin/seller-journeys/${a.id}`),
    });
    const next = new Date(now.getTime() + due.tpl.staffDueDays * 86_400_000).toISOString();
    if (!j.next_contact_at || j.next_contact_at > next) await c.repo.updateJourney(j.id, j.rev, { next_contact_at: next });
    await c.repo.addEvent(j.id, `reminder:${due.tpl.key}`, 'system', null, { skipped: due.skipped.length });
    out.reminded++;
  }
  return out;
}

async function stageActionSystem(c: Ctx, j: JourneyRow, a: Appraisal, action: Action): Promise<boolean> {
  const r = await apply(c, j, action, 'system', null, { next_contact_at: null });
  if (!r.ok) return false;
  await c.notify.syncStatus?.(a.id, 'lost');
  await sendOnce(c, r.value!, a, `sj:${j.id}:stage:${r.value!.stage}`, stageMessage(carOf(a), r.value!.stage, caseLink(c, a.id)));
  return true;
}

// ── リンクで本人のアカウントに紐づける ──────────────────────────────────

export async function claimByLink(c: Ctx, viewer: Viewer & { email: string | null }, appraisalId: string, token: string | null): Promise<Result> {
  if (!(await c.repo.ready())) return { ok: false, error: 'not_ready' };
  const a = await c.repo.getAppraisal(appraisalId);
  if (!a) return { ok: false, error: 'not_found' };
  if (a.user_id === viewer.id) return { ok: true };
  if (a.user_id) return { ok: false, error: 'forbidden' };
  const j = await c.repo.getJourney(appraisalId);
  let tokenOk = false; let jti: string | null = null;
  if (token) {
    const v = verifyLink(token, appraisalId, c.secret, c.now());
    if (v.ok && !(j?.used_tokens ?? []).includes(v.jti)) { tokenOk = true; jti = v.jti; }
  }
  if (!canClaim(a, viewer, tokenOk)) return { ok: false, error: 'forbidden' };
  if (!(await c.repo.attachUser(appraisalId, viewer.id))) return { ok: false, error: 'conflict' };
  if (j) {
    await c.repo.updateJourney(j.id, j.rev, { user_id: viewer.id, used_tokens: jti ? [...j.used_tokens, jti] : j.used_tokens });
    await c.repo.addEvent(j.id, 'account_linked', 'customer', viewer.id, { by: tokenOk ? 'link' : 'email' });
  }
  return { ok: true };
}

// ── 次は買いたい ─────────────────────────────────────────────────────

export async function registerBuyIntent(c: Ctx, viewer: Viewer, appraisalId: string, it: BuyIntent): Promise<Result<JourneyRow>> {
  const l = await load(c, appraisalId, viewer);
  if ('error' in l) return { ok: false, error: l.error };
  if (!l.j) return { ok: false, error: 'not_found' };
  if (l.j.buy_intent) return { ok: false, error: 'already_chosen' };
  const now = c.now().toISOString();
  // 新着通知は、お客様が「知らせてほしい」に同意したときだけ（既存の「保存した検索」を使う）
  const searchId = it.notifyConsent && l.j.user_id ? await c.repo.saveSearch(l.j.user_id, `次のお車：${[it.maker, it.model].filter(Boolean).join(' ') || 'ご希望の条件'}`, savedSearchParams(it)) : null;
  const consent = { ...l.j.consent, ...(it.notifyConsent ? { stock_notice: now } : {}) };
  if (!(await c.repo.updateJourney(l.j.id, l.j.rev, { buy_intent: it, buy_search_id: searchId, consent }))) return { ok: false, error: 'conflict' };
  await c.repo.addEvent(l.j.id, 'buy_intent', viewer.isAdmin ? 'staff' : 'customer', viewer.id, it as unknown as Record<string, unknown>);
  const car = carOf(l.a);
  const j = { ...l.j, buy_intent: it, buy_search_id: searchId, consent, rev: l.j.rev + 1 };
  await sendOnce(c, j, l.a, `sj:${j.id}:buy_intent`, { title: '【BUYMO】次のお車のご希望を受け付けました', text: `ご希望を受け付けました。担当者が、条件に合うお車と、ご購入の流れ（お支払い・ローン・時期）をご案内します。${it.notifyConsent ? '条件に合うお車が出たらお知らせします。' : ''}` }, {
    ops: opsMessage('売却のお客様から「次は買いたい」', car, appraisalId, `${c.notify.site()}/admin/seller-journeys/${appraisalId}`, [
      `希望：${[it.maker, it.model].filter(Boolean).join(' ') || '指定なし'}／予算：${it.budgetMax ? `${it.budgetMax.toLocaleString('ja-JP')}円まで` : '未定'}`,
      `時期：${TIMING_LABEL[it.timing]}／ローン事前確認：${it.loanPrecheck ? '希望' : 'なし'}／新着通知：${it.notifyConsent ? '同意' : 'なし'}`,
      it.note ? `ご要望：${it.note}` : '',
    ].filter(Boolean)),
  });
  return { ok: true, value: j };
}

export { photoChecklist, deadlines, daysLeft };
