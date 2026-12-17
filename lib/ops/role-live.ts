// 立場別マイページの「実データ連携」。DB の行の形（LiveSource）から RoleView を組み立てる。法務確認前の案。
// 画面の枠（どの大項目を出すか）は roles.ts のまま。中身（件数・状態・次にやること）をデータで差し替える。
// 本番DBにはまだつないでいない。つなぐときは server 側で各テーブルを読み、この LiveSource を作るだけにする。
// 見本データ（LIVE_FIXTURES）は実在の取引・店舗ではない。

import { roleByKey, ROLES, type RoleView, type Section, type Row, type Tone } from './roles';
import { nextActions, timeline, DOC_LABEL, TITLE_LABEL, SAMPLE_CASES, formatSchedule, type CaseSnapshot } from './case-view';
import { BILLING_LABEL, PARTNER_TIER_LABEL, SWITCH_STATE_LABEL, billingState, currentCharges, SAMPLE_PARTNERS, type PartnerAccount } from './partner-account';
import { CHARGE_LABEL } from './partner-model';
import { buildLedger, monthlyStatement, amountLabel, STATEMENT_LABEL, SAMPLE_INQUIRIES, type LedgerEntry, type MonthlyStatement } from './inquiry-ledger';
import { VERDICT_LABEL } from './listing-inquiry';
import { monthly, outstanding, stock, SAMPLE_RECORDS, type VehicleRecord } from './accounting';
import { OUTCOME_LABEL, SAMPLE_RECORDS as SAMPLE_CALLS, type AiCallRecord } from './ai-call';
import { plan, CHANNEL_LABEL, type OutboxItem } from './notify';
import { MEDIA_KIND_LABEL, MEDIA_STATE_LABEL, SAMPLE_MEDIA, type MediaItem } from './media';

export type LiveSource = {
  role: string;
  today: string; // YYYY-MM-DD
  case?: CaseSnapshot;
  partner?: PartnerAccount;
  ledger?: LedgerEntry[];
  statement?: MonthlyStatement;
  vehicles?: VehicleRecord[];
  aiCalls?: AiCallRecord[];
  outbox?: OutboxItem[];
  media?: MediaItem[];
  /** SV・本部が見る事業者の一覧 */
  partners?: PartnerAccount[];
};

const man = (n: number) => `${Math.round(n / 10_000).toLocaleString('ja-JP')}万円`;

function put(v: RoleView, k: keyof RoleView['sections'], s: Partial<Section>) {
  const cur = v.sections[k];
  if (!cur) return; // この立場に出さない項目は足さない（枠は roles.ts が決める）
  v.sections[k] = { ...cur, ...s };
}

/** データから RoleView を作る。データがない項目は見本の文言のまま（「見本」の表示を残す） */
export function liveView(src: LiveSource): RoleView {
  const base = roleByKey(src.role);
  if (!base) throw new Error(`立場が不明：${src.role}`);
  const v: RoleView = structuredClone(base);
  v.home = { ...v.home, eyebrow: `${v.home.eyebrow}（データ連携）` };

  if (src.case) applyCase(v, src.case);
  if (src.partner) applyPartner(v, src.partner);
  if (src.ledger && src.partner) applyLedger(v, src.ledger, src.partner, src.statement);
  if (src.vehicles) applyAccounting(v, src.vehicles, src.today);
  if (src.aiCalls) applyAiCalls(v, src.aiCalls);
  if (src.outbox) applyOutbox(v, src.outbox);
  if (src.media) applyMedia(v, src.media);
  if (src.partners) applyPartners(v, src.partners);
  v.next = v.next.slice(0, 3);
  return v;
}

function applyCase(v: RoleView, c: CaseSnapshot) {
  const tl = timeline(c);
  const cur = tl.find((s) => s.state === 'current');
  const acts = nextActions(c);
  if (v.home.steps.length) v.home = { ...v.home, stepNow: Math.max(0, tl.findIndex((s) => s.state === 'current')) };
  if (acts[0]) v.home = { ...v.home, headline: acts[0].label };
  v.next = acts.map((a) => ({ label: a.label, tone: a.tone as Tone }));
  put(v, 'progress', { summary: `いま：${cur?.label ?? '完了'}`, rows: tl.map((s) => ({ k: s.label, v: s.state === 'done' ? '済み' : s.state === 'current' ? 'いま' : 'これから', tone: s.state === 'done' ? 'done' : s.state === 'current' ? 'todo' : 'info' })) });
  const miss = c.docs.filter((d) => d.state === 'missing' || d.state === 'ng');
  put(v, 'docs', { summary: miss.length ? `不足${miss.length}点` : 'すべて確認済み', badge: miss.length ? { text: `${miss.length}点`, tone: 'alert' } : undefined, rows: c.docs.map((d) => ({ k: d.label, v: DOC_LABEL[d.state] + (d.note ? `：${d.note}` : ''), tone: d.state === 'ok' ? 'done' : d.state === 'missing' || d.state === 'ng' ? 'alert' : 'wait' })) });
  put(v, 'title', { summary: TITLE_LABEL[c.title.state], rows: [{ k: '状態', v: TITLE_LABEL[c.title.state] + (c.title.reason ? `（${c.title.reason}）` : ''), tone: c.title.state === 'delayed' ? 'alert' : c.title.state === 'done' ? 'done' : 'wait' }] });
  const pay: Row[] = [];
  if (c.payment.paidAt) pay.push({ k: '振込', v: `済み（${c.payment.paidAt}）`, tone: 'done' });
  else if (c.payment.scheduledAt) pay.push({ k: '振込予定', v: c.payment.scheduledAt, tone: 'wait' });
  else pay.push({ k: '振込', v: '名義変更の完了の後', tone: 'wait' });
  put(v, 'payment', { summary: pay[0].v, rows: pay });
  const sch: Row[] = [];
  if (c.callAt) sch.push({ k: formatSchedule(c.callAt), v: `電話（${c.callFrom ?? '担当者'}）` });
  if (c.pickupAt) sch.push({ k: formatSchedule(c.pickupAt), v: '引取' });
  if (sch.length) put(v, 'schedule', { summary: `${sch.length}件の予定`, rows: sch });
  const unread = c.messages.filter((m) => m.unread).length;
  put(v, 'inquiry', { summary: unread ? `未読${unread}件` : '未読なし', badge: unread ? { text: `未読${unread}`, tone: 'todo' } : undefined });
}

function applyPartner(v: RoleView, p: PartnerAccount) {
  const st = billingState(p);
  const charges = currentCharges(p);
  const tone: Tone = st === 'suspended_unpaid' ? 'alert' : st === 'consent_required' ? 'todo' : st === 'free' ? 'info' : 'done';
  const rows: Row[] = [
    { k: '区分', v: PARTNER_TIER_LABEL[p.tier] },
    { k: '課金の状態', v: BILLING_LABEL[st], tone },
    { k: 'いま動いている料金', v: charges.length ? charges.map((c) => CHARGE_LABEL[c]).join('・') : 'なし' },
    { k: '金額', v: '未確定（単価・加盟店の費用は個別案内）' },
  ];
  if (p.monthCap != null) rows.push({ k: '今月の課金対象', v: `${p.monthCount}件（上限${p.monthCap}件）`, tone: p.monthCount >= p.monthCap ? 'wait' : 'info' });
  v.billing = { plan: PARTNER_TIER_LABEL[p.tier], state: BILLING_LABEL[st], tone, rows };
  v.home = { ...v.home, eyebrow: `${PARTNER_TIER_LABEL[p.tier]}｜${p.name}（データ連携）` };
  const scr: Record<PartnerAccount['screening'], [string, Tone]> = { pending: ['審査中', 'wait'], docs_missing: ['不足書類あり', 'alert'], approved: ['通過', 'done'], rejected: ['今回は見送り（理由は担当者から）', 'info'] };
  put(v, 'screening', { summary: scr[p.screening][0], badge: { text: scr[p.screening][0], tone: scr[p.screening][1] } });
  if (p.screening === 'docs_missing') v.next.unshift({ label: '審査に必要な書類を出してください', tone: 'alert' });
  if (st === 'consent_required' && p.screening === 'approved') v.next.unshift({ label: '料金表に同意すると掲載が始まります（同意まで料金なし）', tone: 'todo' });
  if (st === 'suspended_unpaid') v.next.unshift({ label: 'お支払い期限を過ぎています。担当者へご連絡ください', tone: 'alert' });
  if (p.tier === 'franchise_review' || p.tier === 'franchise') put(v, 'switch', { summary: `切替：${SWITCH_STATE_LABEL[p.switchState]}` });
}

function applyLedger(v: RoleView, ledger: LedgerEntry[], p: PartnerAccount, st?: MonthlyStatement) {
  const mine = ledger.filter((e) => e.shopId === p.id);
  const s = st ?? (mine[0] ? monthlyStatement(ledger, p.id, mine[mine.length - 1].month, new Date()) : null);
  put(v, 'inquiry', {
    summary: `今月${mine.length}件（課金対象${mine.filter((e) => e.billable).length}件）`,
    rows: mine.slice(-6).map((e) => ({ k: `${e.inquiryId}`, v: e.dispute === 'open' ? '申立て中' : VERDICT_LABEL[e.verdict.reason] + (e.overCap ? '・上限超え（課金なし）' : ''), tone: e.billable ? 'todo' : 'info' })),
  });
  if (s) put(v, 'billing', { summary: `${s.month}：${STATEMENT_LABEL[s.state]}`, rows: [{ k: '課金対象', v: `${s.billable}件` }, { k: '対象外', v: `${s.free}件` }, { k: '上限超え', v: `${s.overCap}件` }, { k: '申立て中', v: `${s.disputesOpen}件` }, { k: '金額', v: amountLabel(s) }] });
}

function applyAccounting(v: RoleView, recs: VehicleRecord[], today: string) {
  const y = Number(today.slice(0, 4));
  const m = monthly(recs, y).find((x) => x.period === today.slice(0, 7));
  const o = outstanding(recs);
  const s = stock(recs, today);
  put(v, 'accounting', {
    summary: m ? `今月 販売${m.sold}台・粗利${man(m.grossProfit)}（見本データ）` : '今月の記録なし',
    rows: [
      { k: '在庫', v: `${s.inStock.length}台（60日超${s.over60}台）`, tone: s.over60 ? 'alert' : 'info' },
      { k: '未入金', v: `${o.receivables.length}件・${man(o.receivableTotal)}`, tone: o.receivables.length ? 'wait' : 'done' },
      { k: '未払い', v: `${o.payables.length}件・${man(o.payableTotal)}`, tone: o.payables.length ? 'wait' : 'done' },
    ],
  });
}

function applyAiCalls(v: RoleView, calls: AiCallRecord[]) {
  const up = calls.filter((c) => !c.calledAt);
  const handoff = calls.filter((c) => c.outcome === 'handoff');
  if (up[0]) v.next.push({ label: `確認のお電話（自動音声（AI））：${formatSchedule(up[0].scheduledAt)}`, tone: 'wait' });
  if (handoff[0]) v.next.unshift({ label: `担当者から連絡します（${handoff[0].handoffReason ?? '引き継ぎ'}）`, tone: 'todo' });
  put(v, 'schedule', { rows: [...(v.sections.schedule?.rows ?? []), ...calls.map((c) => ({ k: formatSchedule(c.calledAt ?? c.scheduledAt), v: `確認のお電話：${c.calledAt ? OUTCOME_LABEL[c.outcome] : '予定'}`, tone: (c.outcome === 'handoff' ? 'todo' : 'info') as Tone }))] });
}

function applyOutbox(v: RoleView, ob: OutboxItem[]) {
  const by = (['mypage', 'line', 'email'] as const).map((c) => `${CHANNEL_LABEL[c]}${ob.filter((x) => x.channel === c).length}`);
  put(v, 'notify', { summary: `送信予定：${by.join('・')}（送信はしていない）`, rows: ob.slice(0, 5).map((x) => ({ k: CHANNEL_LABEL[x.channel], v: x.title, tone: 'info' as Tone })) });
}

function applyMedia(v: RoleView, items: MediaItem[]) {
  const cnt = (k: MediaItem['kind'][]) => items.filter((m) => k.includes(m.kind));
  const sum = (xs: MediaItem[]) => (xs.length ? Object.entries(xs.reduce<Record<string, number>>((a, m) => ({ ...a, [MEDIA_STATE_LABEL[m.state]]: (a[MEDIA_STATE_LABEL[m.state]] ?? 0) + 1 }), {})).map(([k, n]) => `${k}${n}`).join('・') : 'なし');
  put(v, 'media_articles', { summary: sum(cnt(['article'])), rows: cnt(['article']).map((m) => ({ k: m.title, v: MEDIA_STATE_LABEL[m.state] })) });
  put(v, 'media_compare', { summary: sum(cnt(['compare'])) });
  put(v, 'media_shops', { summary: sum(cnt(['shop'])) });
  put(v, 'media_ranking', { summary: sum(cnt(['ranking'])) });
  put(v, 'media_areas', { summary: sum(cnt(['area', 'genre'])), rows: cnt(['area', 'genre']).map((m) => ({ k: `${MEDIA_KIND_LABEL[m.kind]}：${m.title}`, v: MEDIA_STATE_LABEL[m.state] })) });
}

function applyPartners(v: RoleView, ps: PartnerAccount[]) {
  const n = (f: (p: PartnerAccount) => boolean) => ps.filter(f).length;
  const scr = n((p) => p.screening === 'pending' || p.screening === 'docs_missing');
  const unpaid = n((p) => p.unpaid);
  put(v, 'screening', { summary: `審査中${scr}件（不足書類${n((p) => p.screening === 'docs_missing')}件）`, badge: scr ? { text: `${scr}件`, tone: 'todo' } : undefined });
  put(v, 'exceptions', { summary: `未払い${unpaid}件`, badge: unpaid ? { text: `未払い${unpaid}`, tone: 'alert' } : undefined });
  put(v, 'area', { summary: `事業者${ps.length}件`, rows: (['registered', 'listing', 'franchise_review', 'franchise'] as const).map((t) => ({ k: PARTNER_TIER_LABEL[t], v: `${n((p) => p.tier === t)}件` })) });
  put(v, 'billing', { summary: `課金の状態：${Object.entries(ps.reduce<Record<string, number>>((a, p) => { const s = BILLING_LABEL[billingState(p)]; return { ...a, [s]: (a[s] ?? 0) + 1 }; }, {})).map(([k, c]) => `${k}${c}`).join('・')}` });
}

// ── 見本データ（Preview 用。DBの行の形で用意） ─────────────────────
const LEDGER = buildLedger(SAMPLE_INQUIRIES, SAMPLE_PARTNERS);
const P = (id: string) => SAMPLE_PARTNERS.find((p) => p.id === id)!;
const ob = (to: string, keys: Parameters<typeof plan>[0]['event'][]) => keys.flatMap((event, i) => plan({ to, event, ref: `R${i}`, at: new Date('2026-12-17T10:00:00+09:00'), prefs: { lineLinked: to.startsWith('C'), emailVerified: true, muted: [], quiet: { from: 21, to: 9 } } }));
const calls = (aud: AiCallRecord['audience']) => SAMPLE_CALLS.filter((c) => c.audience === aud);
const TODAY = '2026-12-17';

export const LIVE_FIXTURES: LiveSource[] = [
  { role: 'kaitori', today: TODAY, case: SAMPLE_CASES.docs, aiCalls: calls('kaitori'), outbox: ob('C-1', ['docs_missing', 'pickup_scheduled']) },
  { role: 'c2c_seller', today: TODAY, case: SAMPLE_CASES.title, aiCalls: calls('c2c_seller'), outbox: ob('C-2', ['title_delayed']) },
  { role: 'c2c_buyer', today: TODAY, case: SAMPLE_CASES.title, aiCalls: calls('c2c_buyer'), outbox: ob('C-3', ['call_scheduled']) },
  { role: 'direct_seller', today: TODAY, case: SAMPLE_CASES.paid, outbox: ob('C-4', ['paid', 'review_request']) },
  { role: 'direct_buyer', today: TODAY, case: SAMPLE_CASES.paid, outbox: ob('C-5', ['title_done', 'review_request']) },
  { role: 'registered', today: TODAY, partner: P('P-001'), outbox: ob('B-1', ['screening_docs_missing']) },
  { role: 'listing', today: TODAY, partner: P('P-003'), ledger: LEDGER, statement: monthlyStatement(LEDGER, 'P-003', '2026-12', new Date('2026-12-17T12:00:00+09:00')), aiCalls: calls('listing'), outbox: ob('B-3', ['inquiry_received', 'statement_ready']) },
  { role: 'franchise_review', today: TODAY, partner: P('P-006'), ledger: LEDGER, aiCalls: calls('franchise_review'), outbox: ob('B-6', ['screening_docs_missing', 'ai_call_scheduled']) },
  { role: 'franchise', today: TODAY, partner: P('P-008'), vehicles: SAMPLE_RECORDS, aiCalls: calls('franchise'), outbox: ob('B-8', ['switch_step']) },
  { role: 'sv', today: TODAY, partners: SAMPLE_PARTNERS, aiCalls: calls('sv'), outbox: ob('O-1', ['handoff_to_staff']) },
  { role: 'hq', today: TODAY, partners: SAMPLE_PARTNERS, vehicles: SAMPLE_RECORDS, aiCalls: calls('hq'), outbox: ob('O-2', ['handoff_to_staff']) },
  { role: 'media', today: TODAY, media: SAMPLE_MEDIA },
];
export const liveFixture = (role: string) => LIVE_FIXTURES.find((f) => f.role === role) ?? null;
export const LIVE_ROLES = ROLES.map((r) => r.key);
