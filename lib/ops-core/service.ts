// 運用の中核の処理。保存先（CoreStore）と時刻・操作者・通知の送り方を受け取る（本番もテストモードも同じ処理を通る）。
import { mergeSettings, settingsFromForm } from './config';
import { newId, type CoreStore } from './store';
import {
  nextStatuses, statusLabel, APPLICATION_KIND_LABEL,
  type Application, type ApplicationKind, type ApplicationStatus, type Contract, type ContractStatus, type ContractType,
  type LedgerEntry, type Notification, type NotifyChannel, type Partner, type PartnerClass, type Review, type ReviewStatus, type Screening, type Settings, type Vehicle,
} from './types';
import { checkEmail, checkPhone, EMAIL_ERROR, PHONE_ERROR } from '@/lib/appraisal-input';

export type Transport = { send(n: Notification): Promise<{ ok: boolean; error?: string }> };
export type Ctx = { store: CoreStore; now: () => Date; actor: string; mode: 'test' | 'live'; transport?: Transport;
  /** 受付の通知（お客様への受付・社内の新着）を既存の受付の仕組みが送る。こちらでは最初から「送らない」で記録し、二重に送らない */
  intakeHandled?: boolean;
  /** 10分以内にまったく同じ内容が届いたら、新しく作らず保存済みの申込を返す（通信が切れて送り直したときの二重登録を防ぐ） */
  reuseRecent?: boolean };

const iso = (c: Ctx) => c.now().toISOString();
const jstMonth = (d: string | Date) => new Date(new Date(d).getTime() + 9 * 3_600_000).toISOString().slice(0, 7);
export const monthOf = jstMonth;
const normPhone = (s: string | null) => (s ? s.replace(/[^\d]/g, '').replace(/^81/, '0') || null : null);
const normEmail = (s: string | null) => (s ? s.trim().toLowerCase() || null : null);

export async function getSettings(c: Ctx): Promise<Settings> { return mergeSettings(await c.store.getSettings()); }
export async function saveSettings(c: Ctx, form: Record<string, string>): Promise<Settings> {
  const s = settingsFromForm(form, await getSettings(c));
  await c.store.saveSettings(s);
  return s;
}

// ── 通知 ───────────────────────────────────────────────────────
const TEMPLATES: Record<string, (a: Application) => { subject: string; body: string }> = {
  received: (a) => ({ subject: `【BUYMO】${APPLICATION_KIND_LABEL[a.kind]}のお申込みを受け付けました（受付番号 ${a.no}）`, body: `${a.name} 様\nお申込みありがとうございます。担当者から改めてご連絡します。\n受付番号：${a.no}\nお急ぎの場合はお電話（050-1721-5674）またはLINE（https://lin.ee/XgqhlBu）へどうぞ。` }),
  status: (a) => ({ subject: `【BUYMO】お申込みの状況：${statusLabel(a.kind, a.status)}（受付番号 ${a.no}）`, body: `${a.name} 様\nお申込み（受付番号 ${a.no}）の状況が「${statusLabel(a.kind, a.status)}」になりました。くわしくは担当者からご連絡します。` }),
  staff_new: (a) => ({ subject: `[新規] ${APPLICATION_KIND_LABEL[a.kind]} No.${a.no} ${a.name}${a.is_test ? '（テスト）' : ''}`, body: `${APPLICATION_KIND_LABEL[a.kind]}の新しい申込です。\n車両：${a.vehicle.maker} ${a.vehicle.model}\n地域：${a.prefecture ?? '—'}\n管理画面で受付してください。` }),
};
/** お客様に状況をお知らせする状態（それ以外は社内だけで進める） */
export const NOTIFY_ON: Record<ApplicationKind, ApplicationStatus[]> = {
  // 買取査定のお知らせは、査定の画面（/admin/appraisals）からの提示メールで届く。ここから送ると二重・食い違いになるため送らない
  kaitori: [],
  omakase: ['reviewing', 'listed', 'sold', 'completed', 'withdrawn', 'rejected'],
};

async function enqueue(c: Ctx, a: Application, template: string, channel: NotifyChannel, to: string | null): Promise<Notification | null> {
  const t = TEMPLATES[template](a);
  const handled = !!c.intakeHandled && (template === 'received' || template === 'staff_new');
  const n: Notification = {
    id: newId(), dedupe_key: `app:${a.id}:${template}:${a.status}:${channel}`, channel, to_address: to, template,
    subject: t.subject, body: t.body, ref_type: 'application', ref_id: a.id, status: handled ? 'skipped' : 'pending', attempts: 0, last_error: handled ? '既存の受付の仕組みで送信' : null, created_at: iso(c), sent_at: null,
  };
  return c.store.insert('ops_notifications', n);
}

async function notifyCustomer(c: Ctx, a: Application, template: 'received' | 'status') {
  await enqueue(c, a, template, 'email', a.email);
  if (a.line_linked) await enqueue(c, a, template, 'line', 'LINE連携済み');
}

/** 作ってから時間が経った送信待ちは、内容が今の状況と合わないおそれがあるので送らない */
const STALE_MS = 24 * 3_600_000;

/**
 * 送信待ちを送る（refId を渡すとその申込の分だけ）。テストモードでは送らずに「テスト」として記録する（外部には何も送らない）。
 * 送る前に「送信待ち → 失敗（送信の途中）」へ条件付きで変えて取り合いを防ぐ。途中で止まっても二重には送らない。
 */
export async function dispatch(c: Ctx, refId?: string): Promise<{ test: number; sent: number; failed: number; skipped: number }> {
  const r = { test: 0, sent: 0, failed: 0, skipped: 0 };
  for (const n of await c.store.list('ops_notifications', refId ? { status: 'pending', ref_id: refId } : { status: 'pending' })) {
    const app = await c.store.get('ops_applications', n.ref_id);
    if (!n.to_address) { await c.store.update('ops_notifications', n.id, { status: 'skipped', last_error: '宛先がない' }); r.skipped++; continue; }
    if (c.mode === 'test' || !c.transport || app?.is_test) { await c.store.update('ops_notifications', n.id, { status: 'test', sent_at: iso(c), attempts: n.attempts + 1 }); r.test++; continue; }
    if (c.now().getTime() - new Date(n.created_at).getTime() > STALE_MS) { await c.store.update('ops_notifications', n.id, { status: 'skipped', last_error: '作成から24時間を過ぎたため送らない' }, { status: 'pending' }); r.skipped++; continue; }
    if (!(await c.store.update('ops_notifications', n.id, { status: 'failed', last_error: '送信の途中で止まった（届いたか未確認）', attempts: n.attempts + 1 }, { status: 'pending' }))) continue;
    const res = await c.transport.send(n).catch((e) => ({ ok: false, error: String(e) }));
    if (res.ok) { await c.store.update('ops_notifications', n.id, { status: 'sent', sent_at: iso(c), last_error: null }); r.sent++; }
    else { await c.store.update('ops_notifications', n.id, { last_error: res.error ?? '送信失敗' }); r.failed++; }
  }
  return r;
}

// ── 申込 ───────────────────────────────────────────────────────
export type ApplyInput = { kind: ApplicationKind; name: string; phone?: string; email?: string; line_linked?: boolean; prefecture?: string; vehicle: Vehicle; detail?: Record<string, string>; is_test?: boolean; source?: string };

export function validateApply(i: ApplyInput): string[] {
  const e: string[] = [];
  if (!i.name?.trim()) e.push('お名前を入力してください');
  if (!normPhone(i.phone ?? null) && !normEmail(i.email ?? null)) e.push('電話番号かメールアドレスのどちらかを入力してください');
  if (i.email && !checkEmail(i.email)) e.push(EMAIL_ERROR);
  if (i.phone && !checkPhone(i.phone)) e.push(PHONE_ERROR);
  if (!i.vehicle?.maker?.trim() || !i.vehicle?.model?.trim()) e.push('メーカーと車種を入力してください');
  if (i.vehicle?.year != null && (i.vehicle.year < 1950 || i.vehicle.year > 2100)) e.push('年式を確認してください');
  if (i.kind === 'omakase' && !i.detail?.timing) e.push('売りたい時期を選んでください');
  return e;
}

const RESEND_MS = 10 * 60_000;
type Content = Pick<Application, 'name' | 'prefecture' | 'vehicle' | 'detail' | 'source'>;
function sameApplication(a: Content, b: Content): boolean {
  const sorted = (o: object) => JSON.stringify(Object.entries(o).filter(([, v]) => v != null && v !== '').sort(([x], [y]) => (x < y ? -1 : 1)));
  const content = ({ user_id: _u, listing_id: _l, ...d }: Record<string, string>) => d; // 会員・出品のつながりは、お客様が書いた内容ではない
  return a.name === b.name && a.prefecture === b.prefecture && a.source === b.source && sorted(a.vehicle) === sorted(b.vehicle) && sorted(content(a.detail)) === sorted(content(b.detail));
}

export async function submitApplication(c: Ctx, i: ApplyInput): Promise<{ ok: true; app: Application } | { ok: false; errors: string[] }> {
  const errors = validateApply(i);
  if (errors.length) return { ok: false, errors };
  const at = iso(c);
  const draft: Omit<Application, 'no'> = {
    id: newId(), kind: i.kind, status: 'new', name: i.name.trim().slice(0, 60),
    phone: normPhone(i.phone ?? null), email: normEmail(i.email ?? null), line_linked: !!i.line_linked, prefecture: i.prefecture?.trim() || null,
    vehicle: { maker: i.vehicle.maker.trim().slice(0, 40), model: i.vehicle.model.trim().slice(0, 60), year: i.vehicle.year ?? null, mileage_km: i.vehicle.mileage_km ?? null, note: i.vehicle.note?.slice(0, 1000) },
    detail: Object.fromEntries(Object.entries(i.detail ?? {}).map(([k, v]) => [k.slice(0, 40), String(v).slice(0, 1000)])),
    partner_id: null, is_test: !!i.is_test, source: i.source ?? 'web', created_at: at, updated_at: at,
  };
  if (c.reuseRecent) {
    const same = (await c.store.list('ops_applications', { kind: draft.kind, phone: draft.phone, email: draft.email }))
      .find((x) => c.now().getTime() - new Date(x.created_at).getTime() < RESEND_MS && sameApplication(x, draft));
    if (same) return { ok: true, app: same };
  }
  const app: Application = { ...draft, no: await c.store.nextNo() };
  await c.store.insert('ops_applications', app);
  await c.store.insert('ops_application_events', { id: newId(), application_id: app.id, from_status: null, to_status: 'new', note: '申込を受け付けた', actor: c.actor, at });
  await notifyCustomer(c, app, 'received');
  await enqueue(c, app, 'staff_new', 'staff', '運営の通知先');
  return { ok: true, app };
}

export async function setApplicationStatus(c: Ctx, id: string, to: ApplicationStatus, note?: string): Promise<Application> {
  const a = await c.store.get('ops_applications', id);
  if (!a) throw new Error('申込が見つかりません');
  if (!nextStatuses(a.kind, a.status).includes(to)) throw new Error(`「${statusLabel(a.kind, a.status)}」から「${statusLabel(a.kind, to)}」へは進められません`);
  const at = iso(c);
  const n = (await c.store.update('ops_applications', id, { status: to, updated_at: at }))!;
  await c.store.insert('ops_application_events', { id: newId(), application_id: id, from_status: a.status, to_status: to, note: note?.slice(0, 300) ?? null, actor: c.actor, at });
  if (NOTIFY_ON[a.kind].includes(to)) await notifyCustomer(c, n, 'status');
  return n;
}

// ── 事業者の区分と権限 ─────────────────────────────────────────
export function classify(p: Partner, contracts: Contract[]): PartnerClass {
  if (p.kind === 'individual') return 'individual';
  if (p.is_direct) return 'direct';
  if (p.screening !== 'approved') return 'registered';
  const signed = (t: ContractType) => contracts.some((k) => k.party_type === 'partner' && k.party_id === p.id && k.type === t && k.status === 'signed');
  if (signed('franchise')) return 'franchise';
  if (signed('listing_fee_consent')) return 'listing';
  return 'registered';
}

export type Permission = 'receive_inquiries' | 'billed_per_inquiry' | 'case_allocation' | 'franchise_badge' | 'individual_listing';
export const PERMISSION_LABEL: Record<Permission, string> = {
  receive_inquiries: '問い合わせを受ける',
  billed_per_inquiry: '問い合わせごとの成果課金',
  case_allocation: '買取案件の配分を受ける',
  franchise_badge: '「BUYMO加盟店」の表示',
  individual_listing: '個人として出品',
};
const MATRIX: Record<PartnerClass, Permission[]> = {
  registered: [],
  listing: ['receive_inquiries', 'billed_per_inquiry'],
  franchise: ['receive_inquiries', 'case_allocation', 'franchise_badge'],
  direct: ['receive_inquiries', 'case_allocation'],
  individual: ['individual_listing'],
};
export function permissions(cls: PartnerClass, p: Pick<Partner, 'screening'>): Permission[] {
  if (p.screening === 'suspended') return [];
  return MATRIX[cls];
}
export const can = (cls: PartnerClass, p: Pick<Partner, 'screening'>, perm: Permission) => permissions(cls, p).includes(perm);

export async function partnerClass(c: Ctx, id: string): Promise<{ partner: Partner; cls: PartnerClass; perms: Permission[] }> {
  const partner = await c.store.get('ops_partners', id);
  if (!partner) throw new Error('事業者が見つかりません');
  const cls = classify(partner, await c.store.list('ops_contracts', { party_id: id }));
  return { partner, cls, perms: permissions(cls, partner) };
}

export async function createPartner(c: Ctx, i: { name: string; kind: Partner['kind']; is_direct?: boolean; prefecture?: string; dealer_id?: string | null }): Promise<Partner> {
  if (!i.name.trim()) throw new Error('名前を入力してください');
  const at = iso(c);
  const p: Partner = { id: newId(), name: i.name.trim().slice(0, 80), kind: i.kind, is_direct: !!i.is_direct, screening: i.kind === 'individual' || i.is_direct ? 'approved' : 'pending', dealer_id: i.dealer_id ?? null, prefecture: i.prefecture?.trim() || null, created_at: at, updated_at: at };
  await c.store.insert('ops_partners', p);
  await c.store.insert('ops_partner_events', { id: newId(), partner_id: p.id, kind: 'created', detail: '登録', actor: c.actor, at });
  return p;
}

export async function setScreening(c: Ctx, id: string, s: Screening, note?: string): Promise<Partner> {
  const p = await c.store.get('ops_partners', id);
  if (!p) throw new Error('事業者が見つかりません');
  const at = iso(c);
  const n = (await c.store.update('ops_partners', id, { screening: s, updated_at: at }))!;
  await c.store.insert('ops_partner_events', { id: newId(), partner_id: id, kind: 'screening', detail: `${p.screening} → ${s}${note ? `：${note}` : ''}`, actor: c.actor, at });
  return n;
}

// ── 問い合わせ課金台帳 ─────────────────────────────────────────
/** 申込を事業者へ送る（問い合わせ）。掲載店なら台帳に1件記録する（同じ申込×同じ店は1回だけ） */
export async function sendToPartner(c: Ctx, appId: string, partnerId: string): Promise<{ app: Application; entry: LedgerEntry | null; note: string }> {
  const app = await c.store.get('ops_applications', appId);
  if (!app) throw new Error('申込が見つかりません');
  const { partner, cls } = await partnerClass(c, partnerId);
  if (!can(cls, partner, 'receive_inquiries')) throw new Error(`${partner.name}は問い合わせを受けられません（区分：${cls}）`);
  const at = iso(c);
  const updated = (await c.store.update('ops_applications', appId, { partner_id: partnerId, updated_at: at }))!;
  await c.store.insert('ops_application_events', { id: newId(), application_id: appId, from_status: app.status, to_status: app.status, note: `問い合わせを ${partner.name} へ送った`, actor: c.actor, at });
  if (!can(cls, partner, 'billed_per_inquiry')) return { app: updated, entry: null, note: '成果課金の対象外の区分（台帳に記録しない）' };
  const r = await recordInquiry(c, partnerId, updated);
  return { app: updated, entry: r.entry, note: r.note };
}

async function recordInquiry(c: Ctx, partnerId: string, app: Application): Promise<{ entry: LedgerEntry | null; note: string }> {
  const s = await getSettings(c);
  const key = `inq:${app.id}:${partnerId}`;
  const existing = (await c.store.list('ops_ledger', { idempotency_key: key }))[0];
  if (existing) return { entry: existing, note: '記録済み（同じ問い合わせは1回だけ）' };
  const month = jstMonth(app.created_at);
  const mine = await c.store.list('ops_ledger', { partner_id: partnerId });
  const since = new Date(app.created_at).getTime() - s.duplicate_days * 86_400_000;
  let dupOf: string | null = null;
  for (const e of mine.filter((x) => x.kind === 'charge' && x.application_id)) {
    const o = await c.store.get('ops_applications', e.application_id!);
    if (!o || new Date(o.created_at).getTime() < since) continue;
    if ((app.phone && o.phone === app.phone) || (app.email && o.email === app.email)) { dupOf = e.id; break; }
  }
  const charged = mine.filter((x) => x.kind === 'charge' && x.month === month).length;
  const overCap = s.monthly_cap != null && charged >= s.monthly_cap;
  const excluded = app.is_test ? 'テストデータ' : dupOf ? `重複（${s.duplicate_days}日以内の同じお客様）` : overCap ? '月の上限を超えた分' : null;
  const e: LedgerEntry = {
    id: newId(), idempotency_key: key, partner_id: partnerId, application_id: app.id, kind: excluded ? 'excluded' : 'charge',
    amount: excluded ? 0 : s.inquiry_unit_price, unit_price: excluded ? null : s.inquiry_unit_price, month,
    reason: excluded ?? '問い合わせ1件', reverses_id: null, actor: c.actor, created_at: iso(c),
  };
  const ins = await c.store.insert('ops_ledger', e);
  return { entry: ins ?? (await c.store.list('ops_ledger', { idempotency_key: key }))[0] ?? null, note: excluded ? `課金なし：${excluded}` : s.inquiry_unit_price == null ? '課金対象（単価は未確定）' : '課金対象' };
}

/** 取消・返金相当の調整（元の記録を打ち消すマイナスの記録。1件につき1回だけ） */
export async function adjust(c: Ctx, entryId: string, reason: string): Promise<LedgerEntry> {
  const e = await c.store.get('ops_ledger', entryId);
  if (!e || e.kind !== 'charge') throw new Error('取り消せる課金の記録ではありません');
  if (!reason.trim()) throw new Error('理由を入力してください');
  const adj: LedgerEntry = {
    id: newId(), idempotency_key: `adj:${entryId}`, partner_id: e.partner_id, application_id: e.application_id, kind: 'adjustment',
    amount: e.amount == null ? null : -e.amount, unit_price: e.unit_price, month: jstMonth(c.now()), reason: reason.trim().slice(0, 200), reverses_id: entryId, actor: c.actor, created_at: iso(c),
  };
  const ins = await c.store.insert('ops_ledger', adj);
  if (!ins) throw new Error('この記録は取消済みです');
  return ins;
}

/** 単価が決まった後に、未確定のまま記録した課金に単価を入れる（記録した月ごと・操作者を残す） */
export async function applyUnitPrice(c: Ctx, month: string): Promise<number> {
  const s = await getSettings(c);
  if (s.inquiry_unit_price == null) throw new Error('単価がまだ未確定です（設定で入力してください）');
  let n = 0;
  for (const e of await c.store.list('ops_ledger', { month })) {
    if (e.amount != null || e.kind === 'excluded') continue;
    const amt = e.kind === 'adjustment' ? -s.inquiry_unit_price : s.inquiry_unit_price;
    await c.store.update('ops_ledger', e.id, { amount: amt, unit_price: s.inquiry_unit_price, reason: `${e.reason}（単価の確定後に記入：${c.actor}）` });
    n++;
  }
  return n;
}

export type MonthlyRow = { partner_id: string; partner_name: string; charges: number; excluded: number; adjustments: number; net_count: number; amount: number | null; unpriced: number };
export async function monthlySummary(c: Ctx, month: string): Promise<MonthlyRow[]> {
  const rows = await c.store.list('ops_ledger', { month });
  const partners = await c.store.list('ops_partners');
  const ids = [...new Set(rows.map((r) => r.partner_id))];
  return ids.map((pid) => {
    const r = rows.filter((x) => x.partner_id === pid);
    const charges = r.filter((x) => x.kind === 'charge').length;
    const adjustments = r.filter((x) => x.kind === 'adjustment').length;
    const unpriced = r.filter((x) => x.kind !== 'excluded' && x.amount == null).length;
    const amount = unpriced ? null : r.reduce((s, x) => s + (x.amount ?? 0), 0);
    return { partner_id: pid, partner_name: partners.find((p) => p.id === pid)?.name ?? pid, charges, excluded: r.filter((x) => x.kind === 'excluded').length, adjustments, net_count: charges - adjustments, amount, unpriced };
  }).sort((a, b) => a.partner_name.localeCompare(b.partner_name, 'ja'));
}

const csvCell = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const toCsv = (rows: unknown[][]) => '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
const KIND_JA = { charge: '課金', excluded: '課金なし', adjustment: '取消・調整' } as const;

export async function ledgerCsv(c: Ctx, month: string): Promise<string> {
  const rows = await c.store.list('ops_ledger', { month });
  const partners = await c.store.list('ops_partners');
  return toCsv([
    ['記録日時', '対象月', '事業者', '種類', '金額（税抜）', '単価', '理由', '申込ID', '打ち消す記録', '冪等キー', '操作者'],
    ...rows.sort((a, b) => a.created_at.localeCompare(b.created_at)).map((r) => [r.created_at, r.month, partners.find((p) => p.id === r.partner_id)?.name ?? r.partner_id, KIND_JA[r.kind], r.amount ?? '未確定', r.unit_price ?? '未確定', r.reason, r.application_id ?? '', r.reverses_id ?? '', r.idempotency_key, r.actor]),
  ]);
}

// ── 会計（台帳から仕訳相当） ───────────────────────────────────
export type JournalLine = { date: string; partner: string; debit: string; credit: string; net: number; tax: number; gross: number; memo: string; ref: string };
export async function journal(c: Ctx, month: string): Promise<{ lines: JournalLine[]; unpriced: number; totals: { net: number; tax: number; gross: number } }> {
  const s = await getSettings(c);
  const rows = (await c.store.list('ops_ledger', { month })).filter((r) => r.kind !== 'excluded');
  const partners = await c.store.list('ops_partners');
  const lines: JournalLine[] = [];
  let unpriced = 0;
  for (const r of rows.sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    if (r.amount == null) { unpriced++; continue; }
    const tax = Math.round(r.amount * s.tax_rate);
    const name = partners.find((p) => p.id === r.partner_id)?.name ?? r.partner_id;
    const neg = r.amount < 0;
    lines.push({
      date: r.created_at.slice(0, 10), partner: name,
      debit: neg ? `${s.accounts.revenue}・${s.accounts.tax}` : s.accounts.receivable,
      credit: neg ? s.accounts.receivable : `${s.accounts.revenue}・${s.accounts.tax}`,
      net: r.amount, tax, gross: r.amount + tax, memo: r.kind === 'adjustment' ? `取消・調整：${r.reason}` : `問い合わせ課金（${r.reason}）`, ref: r.id,
    });
  }
  const totals = lines.reduce((t, l) => ({ net: t.net + l.net, tax: t.tax + l.tax, gross: t.gross + l.gross }), { net: 0, tax: 0, gross: 0 });
  return { lines, unpriced, totals };
}
export async function journalCsv(c: Ctx, month: string): Promise<string> {
  const j = await journal(c, month);
  return toCsv([
    ['日付', '借方', '貸方', '税抜', '消費税', '税込', '取引先', '摘要', '台帳ID'],
    ...j.lines.map((l) => [l.date, l.debit, l.credit, l.net, l.tax, l.gross, l.partner, l.memo, l.ref]),
    [],
    ['合計', '', '', j.totals.net, j.totals.tax, j.totals.gross, '', j.unpriced ? `単価未確定で除外：${j.unpriced}件` : '', ''],
  ]);
}

// ── 契約（電子契約サービスは差し替え可能） ──────────────────────
export type ContractProvider = {
  key: string;
  label: string;
  /** 署名の依頼。外部サービスなら依頼IDを返す。manual は何も送らない */
  send(k: Contract): Promise<{ provider_ref: string | null }>;
};
export const PROVIDERS: Record<string, ContractProvider> = {
  manual: { key: 'manual', label: '書面のアップロードで記録（電子契約は「電子契約」の画面）', async send() { return { provider_ref: null }; } },
};
export const providerFor = (key: string) => PROVIDERS[key] ?? PROVIDERS.manual;

const CONTRACT_NEXT: Record<ContractStatus, ContractStatus[]> = { draft: ['sent', 'cancelled'], sent: ['signed', 'declined', 'cancelled'], signed: [], declined: [], cancelled: [] };

async function contractEvent(c: Ctx, k: Contract, to: ContractStatus, note: string | null) {
  await c.store.insert('ops_contract_events', { id: newId(), contract_id: k.id, from_status: k.status, to_status: to, note, actor: c.actor, at: iso(c) });
}

export async function createContract(c: Ctx, i: { type: ContractType; party_type: Contract['party_type']; party_id: string }): Promise<Contract> {
  const party = i.party_type === 'partner' ? await c.store.get('ops_partners', i.party_id) : await c.store.get('ops_applications', i.party_id);
  if (!party) throw new Error('契約の相手が見つかりません');
  const s = await getSettings(c);
  const at = iso(c);
  const k: Contract = { id: newId(), type: i.type, status: 'draft', party_type: i.party_type, party_id: i.party_id, template_version: s.contract_template_version, provider: s.contract_provider, provider_ref: null, document_path: null, document_sha256: null, document_name: null, sent_at: null, signed_at: null, created_at: at, updated_at: at };
  await c.store.insert('ops_contracts', k);
  await c.store.insert('ops_contract_events', { id: newId(), contract_id: k.id, from_status: null, to_status: 'draft', note: `版：${k.template_version}`, actor: c.actor, at });
  return k;
}

async function moveContract(c: Ctx, id: string, to: ContractStatus, patch: Partial<Contract>, note: string | null) {
  const k = await c.store.get('ops_contracts', id);
  if (!k) throw new Error('契約が見つかりません');
  if (!CONTRACT_NEXT[k.status].includes(to)) throw new Error(`この契約は「${k.status}」のため、この操作はできません`);
  await contractEvent(c, k, to, note);
  return (await c.store.update('ops_contracts', id, { ...patch, status: to, updated_at: iso(c) }))!;
}

export async function sendContract(c: Ctx, id: string): Promise<Contract> {
  const k = await c.store.get('ops_contracts', id);
  if (!k) throw new Error('契約が見つかりません');
  const r = await providerFor(k.provider).send(k);
  return moveContract(c, id, 'sent', { provider_ref: r.provider_ref, sent_at: iso(c) }, `${providerFor(k.provider).label}`);
}

/** 締結の記録。署名済み書面（PDFなど）の保管先とハッシュを必ず残す */
export async function markSigned(c: Ctx, id: string, doc: { name: string; sha256: string; path: string }): Promise<Contract> {
  if (!/^[0-9a-f]{64}$/.test(doc.sha256)) throw new Error('書面のハッシュが正しくありません');
  if (!doc.path || !doc.name) throw new Error('署名済みの書面を添付してください');
  return moveContract(c, id, 'signed', { signed_at: iso(c), document_name: doc.name.slice(0, 120), document_sha256: doc.sha256, document_path: doc.path }, `書面：${doc.name}`);
}
export const declineContract = (c: Ctx, id: string, note: string) => moveContract(c, id, 'declined', {}, note || null);
export const cancelContract = (c: Ctx, id: string, note: string) => moveContract(c, id, 'cancelled', {}, note || null);

// ── 口コミ ─────────────────────────────────────────────────────
export function reviewFlags(body: string, rating: number): string[] {
  const f: string[] = [];
  if (body.trim().length < 10) f.push('本文が短い');
  if (/https?:\/\//i.test(body)) f.push('URLを含む');
  if (/0\d{1,4}-?\d{1,4}-?\d{3,4}/.test(body)) f.push('電話番号を含む');
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(body)) f.push('メールアドレスを含む');
  if (rating <= 1) f.push('低い評価（内容を確認。評価の高低で非公開にしない）');
  return f;
}

export async function submitReview(c: Ctx, i: { application_id: string; rating: number; body: string; author_name: string }): Promise<Review> {
  const app = await c.store.get('ops_applications', i.application_id);
  if (!app) throw new Error('申込が見つかりません');
  if (app.status !== 'completed') throw new Error('取引が完了した申込だけ口コミを書けます');
  if (!app.partner_id) throw new Error('担当店のない申込には口コミを書けません');
  if (!Number.isInteger(i.rating) || i.rating < 1 || i.rating > 5) throw new Error('評価は1〜5で選んでください');
  if (i.body.trim().length > 1000) throw new Error('本文は1000文字までです');
  if ((await c.store.list('ops_reviews', { application_id: app.id })).length) throw new Error('この取引の口コミは投稿済みです');
  const at = iso(c);
  const r: Review = { id: newId(), partner_id: app.partner_id, application_id: app.id, author_name: (i.author_name.trim() || '匿名').slice(0, 30), rating: i.rating, body: i.body.trim(), status: 'pending', flags: reviewFlags(i.body, i.rating), moderation_note: null, reply: null, reply_at: null, created_at: at, updated_at: at };
  await c.store.insert('ops_reviews', r);
  return r;
}

export async function moderateReview(c: Ctx, id: string, status: Exclude<ReviewStatus, 'pending'>, note: string): Promise<Review> {
  const r = await c.store.get('ops_reviews', id);
  if (!r) throw new Error('口コミが見つかりません');
  if (status !== 'published' && !note.trim()) throw new Error('非公開・掲載しない場合は理由を記録してください');
  return (await c.store.update('ops_reviews', id, { status, moderation_note: note.trim() ? `${note.trim().slice(0, 200)}（${c.actor}）` : null, updated_at: iso(c) }))!;
}

export async function replyReview(c: Ctx, id: string, reply: string): Promise<Review> {
  const r = await c.store.get('ops_reviews', id);
  if (!r) throw new Error('口コミが見つかりません');
  if (r.reply) throw new Error('返信は1回までです');
  if (!reply.trim() || reply.trim().length > 500) throw new Error('返信は1〜500文字で入力してください');
  return (await c.store.update('ops_reviews', id, { reply: reply.trim(), reply_at: iso(c), updated_at: iso(c) }))!;
}

/** 公開ページに出す口コミ（公開中だけ） */
export async function publicReviews(c: Ctx, partnerId: string): Promise<Review[]> {
  return (await c.store.list('ops_reviews', { partner_id: partnerId, status: 'published' })).sort((a, b) => b.created_at.localeCompare(a.created_at));
}
