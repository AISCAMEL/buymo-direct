// 申込の一元管理：受付 → 重複判定 → 送信（自動返信・社内通知・案件ボード登録）→ 後追い → 対応済みで停止。
//
// - 入口（買取LP・サイトの正式査定・マイページの査定依頼・廃車LP・お問い合わせ・すぐ買取の選択）は、すべて intakeLead() を通す。
// - 同じお客様（電話かメールが一致・同じ種類・30日以内・まだ終わっていない）は1件にまとめる。2回目以降は「再申込」として
//   社内に知らせる。申込者への自動返信は、まとめた場合も「申込1回ごと」に必ず送る（お客様から見れば毎回が新しい申込なので）。
//   二重送信を防ぐ印（dedupe_key）は、メールアドレス単位でも案件単位でもなく、受付（ref）単位にする。
// - 送信はすべて inquiry_outbox に記録する。失敗は間隔を空けて再送（10分→1時間→6時間→1日）、5回失敗で dead（手動確認）。
// - 申込テーブル（inquiries）が本番DBにまだ無いあいだは、その場で送信し、失敗したものを audit_logs に残す（再送できる）。
import { MemoryStore, type LeadStore } from '@/lib/leads/store';
import { liveTransport, type SendResult, type Transport } from '@/lib/leads/transport';
import {
  MAX_ATTEMPTS, OPEN_STATUSES, RETRY_MINUTES, isDeletedLead, normEmail, normPhone,
  type Job, type JobKind, type Lead, type LeadInput, type LeadStatus,
} from '@/lib/leads/types';
import {
  autoreplyEmail, autoreplyLine, customerSnapshot, digestText, followupEmail, internalSnapshot, opsEmail, slackNew,
  type CustomerSnapshot, type DigestItem, type InternalSnapshot,
} from '@/lib/leads/messages';
import { mailErrorJa } from '@/lib/email-error';
import { isBusinessDay, jstParts } from '@/lib/kaitori-lead';
import { blockChoices, blockedMark, findBlock, type BlockKind, type BlockStore, type BlockedMark, type InquiryBlock } from '@/lib/leads/blocks';

export type AuditSink = {
  /** 送信の失敗を残す（申込テーブルが無いときの記録先） */
  failed(job: Job, lead: Lead | null): Promise<void>;
};

export type Deps = {
  store: LeadStore; tx: Transport; now: () => Date; audit?: AuditSink;
  /** ブロック（業者の営業など）の一覧。無ければブロックの確認をしない */
  blocks?: BlockStore;
  /** ステップメール（lib/step-mail）。無ければステップメールは送らない・後追いは従来どおり */
  step?: import('@/lib/step-mail/engine').StepEnv;
};

export type IntakeResult = {
  leadId: string | null;
  caseId: string | null;
  /** 同じお客様の申込にまとめた（再申込） */
  duplicate: boolean;
  /** 一元管理（DB）に記録できたか。false＝申込テーブル未作成のため、その場で送信だけした */
  persistent: boolean;
  jobs: { kind: JobKind; status: Job['status']; error?: string | null }[];
  /** 申込者への自動返信メール：sent＝送信済み／delayed＝まだ送れていない（記録して再送）／none＝メール未入力 */
  mail: MailState;
  /** ブロック済みの相手からの申込（見送り・ブロック済みとして記録し、何も送らない） */
  blocked?: boolean;
};

export type MailState = 'sent' | 'delayed' | 'none';
/** 申込が社内に届いたか（一元管理に記録できた、または社内への送信が1つでも成功した） */
export function intakeAccepted(r: IntakeResult | null): boolean {
  if (!r) return false;
  return r.persistent || !!r.blocked || r.jobs.some((j) => j.status === 'sent' && (j.kind === 'gas' || j.kind === 'ops_email' || j.kind === 'slack'));
}

/** おまかせ出品の申込か（お問い合わせと同じ kind なので、受付の記録で見分ける） */
const isOmakase = (refs: { table: string }[]) => refs.some((r) => r.table === 'ops_applications');

const DAY = 86_400_000;
/** 同じ案件への自動返信の上限（1時間あたり）。他人のアドレスを使った大量送信よけで、ふつうの申込では届かない回数にする */
export const AUTOREPLY_MAX_PER_HOUR = 20;
const BOARD_STAGE: Record<LeadStatus, string> = { new: '新規受付', contacted: '査定中', in_review: '査定中', quoted: '商談中', won: '契約', lost: '完了', closed: '完了' };

// ── 受付 ────────────────────────────────────────────────────────────

/**
 * 受付。保存先（DB）が途中で失敗しても、自動返信と社内通知は必ず試みる。
 * intakeWith は「登録 → 送信」の順なので、登録の段階で失敗したときはまだ何も送っていない（やり直しても二重にならない）。
 */
export async function intakeLead(input: LeadInput, deps: Deps): Promise<IntakeResult> {
  const persistent = await deps.store.ready().catch(() => false);
  try {
    return await intakeWith(input, deps, persistent);
  } catch (e) {
    if (!persistent) throw e;
    console.error('[inquiry] 申込の記録に失敗したため、記録なしで自動返信・社内通知を送ります:', e instanceof Error ? e.message : e);
    return intakeWith(input, deps, false);
  }
}

async function intakeWith(input: LeadInput, deps: Deps, persistent: boolean): Promise<IntakeResult> {
  const now = deps.now();
  const store = persistent ? deps.store : new MemoryStore(false);
  const phone = normPhone(input.phone);
  const email = normEmail(input.email);
  const refEntry = { table: input.ref.table, id: input.ref.id, source: input.entry, at: now.toISOString() };
  const payload = { c: customerSnapshot(input), i: internalSnapshot(input), register: input.register };

  // 同じ受付の二重送信（同じ ref）は何もしない
  if (persistent && input.ref.id) {
    const same = await store.findLeadByRef(input.ref.table, input.ref.id);
    if (same) return { leadId: same.id, caseId: same.case_id, duplicate: true, persistent, jobs: [], mail: await mailStateByRef(store, same.id, input, email) };
  }

  // ブロック済みの相手（業者の営業など）：記録だけ残し（見送り・ブロック済み）、自動返信・社内通知・Slack・LINE・案件ボードは送らない。
  // 確認に失敗したときは findBlock が null を返す（ふだんどおり受け付ける）。
  const block = deps.blocks ? await findBlock({ email: input.email, phone: input.phone }, deps.blocks) : null;
  if (block) return intakeBlocked(input, block, { store, persistent, phone, email, refEntry, now });

  // おまかせ出品とふつうのお問い合わせは、別の案件として受け付ける（自動返信がどちらにも届くように）
  const existing = await store.findOpen(phone, email, input.kind, now, (l) => isOmakase(l.refs) === isOmakase([refEntry]));
  const queued: Job[] = [];
  const adhoc = new Set<string>();
  const add = async (kind: JobKind, key: string, extra: Record<string, unknown> = {}) => {
    const row = { lead_id: lead.id, kind, dedupe_key: key, payload: { ...payload, ...extra } };
    try {
      const j = await store.enqueue(row, now);
      if (j) queued.push(j);
    } catch (e) {
      // 送信の記録が作れなくても送信そのものは行う（結果は audit_logs とログに残す）
      console.error(`[inquiry] ${kind} の記録に失敗（送信は続けます）:`, e instanceof Error ? e.message : e);
      const t = now.toISOString();
      const j: Job = { id: `adhoc-${kind}-${queued.length}`, ...row, status: 'pending', attempts: 0, next_attempt_at: t, last_error: null, sent_at: null, created_at: t, updated_at: t };
      adhoc.add(j.id); queued.push(j);
    }
  };

  let lead: Lead;
  if (existing) {
    const entries = existing.entries + 1;
    await store.updateLead(existing.id, {
      refs: [...existing.refs, refEntry], entries,
      phone_norm: existing.phone_norm ?? phone, email_norm: existing.email_norm ?? email, user_id: existing.user_id ?? input.userId ?? null,
    }, now);
    lead = (await store.getLead(existing.id)) ?? existing;
    // 再申込：案件は1つにまとめるが、申込者への自動返信は申込ごとに送る。
    // 印は受付ごと（同時に2件届いても、回数だけの印のように片方が消えない）
    const key = `${lead.id}:${submissionKey(input)}`;
    if (input.register) await add('gas_note', `gas_note:${key}`, { n: entries });
    const recent = (await store.jobsForLead(lead.id)).filter((j) => j.kind === 'autoreply_email' && now.getTime() - new Date(j.created_at).getTime() < 3600_000).length;
    if (recent < AUTOREPLY_MAX_PER_HOUR) {
      if (email) await add('autoreply_email', `autoreply_email:${key}`, { to: email, n: entries });
      if (lead.user_id && input.userId === lead.user_id) await add('autoreply_line', `autoreply_line:${key}`, { n: entries });
    } else console.error(`[inquiry] 自動返信を止めました：同じ案件への申込が1時間に${AUTOREPLY_MAX_PER_HOUR}回を超えました（${lead.case_id ?? lead.id}）`);
    await add('ops_email', `ops_email:${key}`, { n: entries });
    await add('slack', `slack:${key}`, { n: entries, reply_key: `autoreply_email:${key}` });
  } else {
    lead = await store.createLead({
      kind: input.kind, name: input.name, phone_norm: phone, email_norm: email, user_id: input.userId ?? null,
      summary: input.summary.slice(0, 200), refs: [refEntry],
    }, now);
    // 案件ボードを先に：受付番号（案件ID）を自動返信・通知に入れるため
    if (input.register) await add('gas', `gas:${lead.id}`);
    if (email) await add('autoreply_email', `autoreply_email:${lead.id}`, { to: email });
    if (input.userId) await add('autoreply_line', `autoreply_line:${lead.id}`);
    await add('ops_email', `ops_email:${lead.id}:1`, { n: 1 });
    await add('slack', `slack:${lead.id}:1`, { n: 1, reply_key: `autoreply_email:${lead.id}` });
  }

  // 1つの送信の失敗（記録の更新エラーなど）で、残りの送信を止めない
  const mine: Job[] = [];
  for (const j of queued) {
    let result: Job = j;
    const tracked: LeadStore = trackingStore(store, (patch) => { result = { ...result, ...patch }; }, adhoc.has(j.id), () => [...mine, result]);
    try { await processJob(j, { ...deps, store: tracked }); }
    catch (e) { console.error(`[inquiry] ${j.kind} の結果を記録できませんでした:`, e instanceof Error ? e.message : e); }
    mine.push(result);
  }
  if (deps.audit) {
    for (const j of mine) if ((!persistent || adhoc.has(j.id)) && (j.status === 'failed' || j.status === 'dead')) await deps.audit.failed(j, await store.getLead(lead.id).catch(() => lead)).catch(() => {});
  }
  const fresh = (await store.getLead(lead.id).catch(() => null)) ?? lead;
  return {
    leadId: persistent ? fresh.id : null,
    caseId: fresh.case_id,
    duplicate: !!existing,
    persistent,
    jobs: mine.map((j) => ({ kind: j.kind, status: j.status, error: j.last_error })),
    mail: !email ? 'none' : mine.some((j) => j.kind === 'autoreply_email' && j.status === 'sent') ? 'sent' : 'delayed',
  };
}

/** 受付1回を表す印。元の受付データの ID があればそれ、無ければ（保存に失敗したとき）その場で作る */
function submissionKey(input: LeadInput): string {
  return input.ref.id ? `${input.ref.table}:${input.ref.id}` : crypto.randomUUID();
}

/** 送信の結果を手元にも控える（DB の更新に失敗しても、画面と通知に正しい結果を出すため） */
function trackingStore(store: LeadStore, onUpdate: (p: Partial<Job>) => void, adhoc: boolean, current: () => Job[]): LeadStore {
  const s = Object.create(store) as LeadStore;
  s.updateJob = async (id, patch, now) => { onUpdate(patch); if (!adhoc) await store.updateJob(id, patch, now); };
  s.jobsForLead = async (id) => {
    const saved = await store.jobsForLead(id).catch(() => [] as Job[]);
    const mine = current();
    return [...saved.filter((x) => !mine.some((m) => m.id === x.id)), ...mine];
  };
  return s;
}

/** 同じ受付が二重に届いたとき：最初に届いた分の自動返信の結果を返す */
async function mailStateByRef(store: LeadStore, leadId: string, input: LeadInput, email: string | null): Promise<MailState> {
  if (!email) return 'none';
  const jobs = (await store.jobsForLead(leadId)).filter((j) => j.kind === 'autoreply_email');
  const mine = jobs.find((j) => j.dedupe_key.endsWith(`:${submissionKey(input)}`)) ?? jobs[0];
  return mine?.status === 'sent' ? 'sent' : 'delayed';
}

async function intakeBlocked(
  input: LeadInput, block: InquiryBlock,
  c: { store: LeadStore; persistent: boolean; phone: string | null; email: string | null; refEntry: Lead['refs'][number]; now: Date },
): Promise<IntakeResult> {
  console.warn(`[inquiry-block] ブロック済み（${block.kind}）の相手からの申込を、通知なしで記録しました：${input.entry}`);
  if (!c.persistent) return { leadId: null, caseId: null, duplicate: false, persistent: false, jobs: [], mail: c.email ? 'delayed' : 'none', blocked: true };
  const lead = await c.store.createLead({
    kind: input.kind, name: input.name, phone_norm: c.phone, email_norm: c.email, user_id: input.userId ?? null,
    summary: input.summary.slice(0, 200), refs: [c.refEntry],
  }, c.now);
  const mark: BlockedMark = { block_id: block.id, kind: block.kind, value: block.value, at: c.now.toISOString(), via: 'arrival' };
  await c.store.updateLead(lead.id, { status: 'lost', status_at: c.now.toISOString(), followups: { ...(lead.followups ?? {}), blocked: mark } }, c.now);
  return { leadId: lead.id, caseId: lead.case_id, duplicate: false, persistent: true, jobs: [], mail: c.email ? 'delayed' : 'none', blocked: true };
}

// ── 送信 ────────────────────────────────────────────────────────────

function boardId(lead: Lead | null): string | null {
  if (!lead) return null;
  const b = [...lead.refs].reverse().find((r) => r.table === 'board' && r.id);
  return b?.id ?? (lead.case_id && !lead.case_id.startsWith('WB-') ? lead.case_id : null);
}

/** 社内通知に書く自動返信の結果。今回の申込の分（replyKey）だけを見る（前回の「送信済み」を今回の結果として出さない） */
function autoreplyNote(jobs: Job[], hasEmail: boolean, replyKey?: string): string {
  const a = jobs.find((j) => j.kind === 'autoreply_email' && (!replyKey || j.dedupe_key === replyKey));
  if (!a) return hasEmail ? '自動返信なし' : 'メール未入力のため自動返信なし（電話・LINEで連絡）';
  if (a.status === 'sent') return '申込者へ自動返信メール送信済み';
  if (a.status === 'skipped') return `自動返信メールは送っていません（${a.last_error ?? '未設定'}）`;
  return `自動返信メール未送信（${a.last_error ? `${mailErrorJa(a.last_error)}・` : ''}${a.status === 'dead' ? '手動でご連絡ください' : '再送待ち'}）`;
}

async function send(job: Job, lead: Lead | null, deps: Deps): Promise<SendResult> {
  const { tx, store } = deps;
  const p = job.payload as { c?: CustomerSnapshot; i?: InternalSnapshot; to?: string; n?: number; step?: 'q2' | 'q5'; text?: string; reply_key?: string };
  const site = tx.site();
  // その申込の詳細を直接開く。申込テーブルが無いときの仮の案件（ID が UUID でない）は詳細が無いので一覧へ
  const adminUrl = `${site}/admin/inquiries${lead && /^[0-9a-f-]{36}$/i.test(lead.id) ? `/${lead.id}` : ''}`;
  const caseId = lead?.case_id ?? null;

  switch (job.kind) {
    case 'notify_email': {
      const q = job.payload as { to?: string; subject?: string; html?: string };
      if (!q.to) return { ok: false, skipped: true, error: '宛先なし' };
      return tx.email(q.to, String(q.subject ?? ''), String(q.html ?? ''));
    }
    case 'notify_line': {
      const q = job.payload as { userId?: string; text?: string };
      if (!q.userId) return { ok: false, skipped: true, error: '会員ではない' };
      return tx.line(q.userId, String(q.text ?? ''));
    }
    case 'gas': {
      const i = p.i!;
      const text = [`受付：${i.entry}`, `受付番号（サイト）：${caseId ?? '—'}`, ...i.lines, i.internalNotes ? `社内メモ：${i.internalNotes}` : null, `流入元：${i.source ?? '—'}`].filter(Boolean).join('\n');
      // Slack をこのサイトから送るときは「記録だけ」（type case）。送らないときは GAS に Slack 通知まで任せる（buymo_lead）。
      const body = tx.slackConfigured()
        ? { type: 'case', name: i.name, phone: i.phone ?? '', tel: i.phone ?? '', email: i.email ?? '', genre: `${i.entry}｜${i.summary}`.slice(0, 200), stage: '新規受付', amount: 0, memo: text.slice(0, 1500) }
        : {
          type: 'buymo_lead', source: (i.source ?? i.entry).slice(0, 300),
          genre: [i.entry, i.summary, i.email ? `メール：${i.email}` : 'メール：未入力'].join('｜').slice(0, 300),
          // email 欄は空にする（GAS が旧サイトの案内メールを送らないように）。メールはジャンル欄・本文に書く。
          name: i.name, phone: i.phone ?? '', email: '', car: i.summary, message: text, photos: [],
        };
      const r = await tx.gas(body);
      if (r.ok) {
        const id = String(r.data?.id ?? r.data?.caseId ?? '');
        if (lead && /^[A-Z]{2,4}-\d+$/.test(id)) {
          const refs = [...lead.refs, { table: 'board', id, source: '案件ボード', at: deps.now().toISOString() }];
          // 案件ボードの案件IDを受付番号にする（他の申込と重なっていたら、サイトの受付番号のまま）
          try { await store.updateLead(lead.id, { refs, case_id: id }, deps.now()); }
          catch { await store.updateLead(lead.id, { refs }, deps.now()); }
        }
      }
      return r;
    }
    case 'gas_note': {
      const id = boardId(lead);
      if (!id) return { ok: false, skipped: true, error: '案件ボードの案件IDがありません' };
      const i = p.i!;
      return tx.gas({ type: 'note', id, text: `同じお客様から再申込（${p.n ?? 2}回目）：${i.entry}｜${i.summary}${i.phone ? `｜電話 ${i.phone}` : ''}${i.email ? `｜${i.email}` : ''}`.slice(0, 480) });
    }
    case 'autoreply_email': {
      const to = normEmail(p.to);
      if (!to) return { ok: false, skipped: true, error: '宛先なし' };
      const m = autoreplyEmail(p.c!, caseId, p.n ?? 1);
      return tx.email(to, m.subject, m.html);
    }
    case 'autoreply_line': {
      if (!lead?.user_id) return { ok: false, skipped: true, error: '会員ではない' };
      return tx.line(lead.user_id, autoreplyLine(p.c!, caseId));
    }
    case 'ops_email': {
      const to = tx.opsEmail();
      if (!to) return { ok: false, skipped: true, error: 'OPS_EMAIL 未設定' };
      const m = opsEmail(p.i!, { case_id: caseId, entries: p.n ?? 1 }, adminUrl);
      return tx.email(to, m.subject, m.html);
    }
    case 'slack': {
      if (!tx.slackConfigured()) return { ok: false, skipped: true, error: 'SLACK_KAITORI_WEBHOOK_URL 未設定（案件ボードの通知で代替）' };
      const jobs = lead ? await store.jobsForLead(lead.id) : [];
      return tx.slack(slackNew(p.i!, { case_id: caseId, entries: p.n ?? 1 }, adminUrl, autoreplyNote(jobs, !!normEmail(p.i?.email), p.reply_key)));
    }
    case 'followup_email': {
      // 対応が進んだら（査定額提示の状態でなくなったら）送らない
      if (!lead || lead.status !== 'quoted') return { ok: false, skipped: true, error: `状態が変わったため送らない（${lead?.status ?? '削除'}）` };
      if (followupsStopped(lead)) return { ok: false, skipped: true, error: '担当者が後追いを停止' };
      if (await hasOptedOut(lead, store)) return { ok: false, skipped: true, error: 'お客様が配信停止' };
      const to = normEmail(p.to ?? lead.email_norm);
      if (!to) return { ok: false, skipped: true, error: '宛先なし' };
      const m = followupEmail(p.step ?? 'q2', lead.name ?? 'お客', caseId);
      return tx.email(to, m.subject, m.html);
    }
    case 'step_mail': {
      if (!lead || !deps.step) return { ok: false, skipped: true, error: 'ステップメールを送れない環境' };
      const { sendStep } = await import('@/lib/step-mail/engine');
      return sendStep(job, lead, deps, deps.step);
    }
    case 'digest': {
      const text = p.text ?? '';
      if (tx.slackConfigured()) { const r = await tx.slack({ text }); if (r.ok) return r; }
      const ops = tx.opsEmail();
      if (ops) { const r = await tx.email(ops, '【BUYMO】対応が止まっている申込があります', `<pre style="font-family:sans-serif;white-space:pre-wrap">${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>`); if (r.ok) return r; }
      return { ok: false, error: '通知先がありません（SLACK_KAITORI_WEBHOOK_URL・OPS_EMAIL）' };
    }
  }
  return { ok: false, error: `unknown job ${job.kind}` };
}

export async function processJob(job: Job, deps: Deps): Promise<Job['status']> {
  const now = deps.now();
  const lead = job.lead_id ? await deps.store.getLead(job.lead_id) : null;
  let r: SendResult;
  // ステップメールは定期処理が2つ重なっても1通だけにする（先に取ったほうだけが送る）
  if (job.kind === 'step_mail' && !(await deps.store.claimJob(job, new Date(now.getTime() + 10 * 60_000), now))) return 'pending';
  // 削除済み（論理削除）の申込へ後追い・ステップメールは送らない
  if (lead && isDeletedLead(lead) && (job.kind === 'followup_email' || job.kind === 'step_mail' || job.kind === 'digest')) r = { ok: false, skipped: true, error: '削除済みのため送らない' };
  // ブロック済みの相手には何も送らない（社内リマインドは申込に紐づかないので対象外）
  else if (lead && blockedMark(lead)) r = { ok: false, skipped: true, error: 'ブロック済みの相手のため送らない' };
  else try { r = await send(job, lead, deps); } catch (e) { r = { ok: false, error: e instanceof Error ? e.message : String(e) }; }
  if (r.deferUntil) {
    await deps.store.updateJob(job.id, { status: 'pending', next_attempt_at: r.deferUntil, last_error: r.error ?? null }, now);
    return 'pending';
  }
  const attempts = job.attempts + 1;
  if (r.ok) {
    await deps.store.updateJob(job.id, { status: 'sent', attempts, sent_at: now.toISOString(), last_error: null }, now);
    return 'sent';
  }
  if (r.skipped) {
    // メールの設定漏れなどで自動返信が出ないのは障害なので、ログで気づけるようにする
    if (job.kind === 'autoreply_email' && !(lead && (blockedMark(lead) || isDeletedLead(lead)))) console.error('[inquiry] 自動返信メールを送れません:', r.error);
    await deps.store.updateJob(job.id, { status: 'skipped', attempts, last_error: r.error ?? null }, now);
    return 'skipped';
  }
  const dead = attempts >= MAX_ATTEMPTS;
  const wait = RETRY_MINUTES[Math.min(attempts - 1, RETRY_MINUTES.length - 1)];
  await deps.store.updateJob(job.id, {
    status: dead ? 'dead' : 'failed', attempts, last_error: (r.error ?? 'error').slice(0, 500),
    next_attempt_at: new Date(now.getTime() + wait * 60_000).toISOString(),
  }, now);
  console.error(`[inquiry] ${job.kind} の送信に失敗（${attempts}回目${dead ? '・手動確認へ' : ''}）:`, r.error);
  return dead ? 'dead' : 'failed';
}

/** 再送の時刻が来た送信をまとめて処理 */
export async function processDue(deps: Deps, limit = 30, since?: Date): Promise<{ processed: number; sent: number; failed: number }> {
  if (!(await deps.store.ready().catch(() => false))) return { processed: 0, sent: 0, failed: 0 };
  const jobs = await deps.store.dueJobs(deps.now(), limit, since);
  let sent = 0; let failed = 0;
  for (const j of jobs) { const s = await processJob(j, deps); if (s === 'sent') sent++; else if (s === 'failed' || s === 'dead') failed++; }
  return { processed: jobs.length, sent, failed };
}

/** 管理画面の「再送」：dead・failed・skipped をもう一度送る */
export async function resendJob(jobId: string, deps: Deps): Promise<Job['status'] | null> {
  const j = await deps.store.getJob(jobId);
  if (!j || j.status === 'sent') return j?.status ?? null;
  await deps.store.updateJob(j.id, { status: 'pending', next_attempt_at: deps.now().toISOString() }, deps.now());
  return processJob({ ...j, status: 'pending', attempts: Math.min(j.attempts, MAX_ATTEMPTS - 1) }, deps);
}

// ── 状態の更新 ───────────────────────────────────────────────────────

const RANK: Record<LeadStatus, number> = { new: 0, contacted: 1, in_review: 2, quoted: 3, won: 4, lost: 4, closed: 4 };

export async function setLeadStatus(leadId: string, status: LeadStatus, deps: Deps): Promise<boolean> {
  const lead = await deps.store.getLead(leadId);
  if (!lead || isDeletedLead(lead) || lead.status === status) return false;
  const now = deps.now();
  await deps.store.updateLead(leadId, { status, status_at: now.toISOString() }, now);
  await afterStatusChange(lead, status, deps);
  return true;
}

/** 状態を変えたあとの片付け（lead は変える前の案件）：送っていない後追いを止め、案件ボードに合わせる */
export async function afterStatusChange(lead: Lead, status: LeadStatus, deps: Deps): Promise<void> {
  const now = deps.now();
  if (!OPEN_STATUSES.includes(status)) {
    // 対応済み：送っていない後追いは止める
    for (const j of await deps.store.jobsForLead(lead.id)) {
      if ((j.kind === 'followup_email' || j.kind === 'digest' || (j.kind === 'step_mail' && status !== 'won')) && (j.status === 'pending' || j.status === 'failed')) {
        await deps.store.updateJob(j.id, { status: 'skipped', last_error: `対応済み（${status}）のため停止` }, now);
      }
    }
  }
  // 案件ボードのステージも合わせる（LINE通知の重複が直るまでは既定で止めておく：INQUIRY_BOARD_SYNC=on で有効）
  const id = boardId(lead);
  if (id && process.env.INQUIRY_BOARD_SYNC === 'on' && BOARD_STAGE[status] !== BOARD_STAGE[lead.status]) {
    const r = await deps.tx.gas({ type: 'case', id, stage: BOARD_STAGE[status] }).catch((e) => ({ ok: false, error: String(e) }));
    if (!r.ok) console.error('[inquiry] 案件ボードのステージ更新に失敗:', r.error);
  }
}

/** お客様が自動メールの配信を停止しているか（同じメールアドレスの別の案件で停止した場合も含む） */
export async function hasOptedOut(lead: Pick<Lead, 'followups' | 'email_norm'>, store: LeadStore): Promise<boolean> {
  if (lead.followups?.optout_at) return true;
  if (!lead.email_norm) return false;
  return (await store.listLeadsMatching('email', lead.email_norm, 100)).some((l) => !!l.followups?.optout_at);
}

/** お客様への後追い（声かけメール）を止めているか */
export function followupsStopped(lead: Pick<Lead, 'followups'>): boolean {
  return !!lead.followups?.stopped_at;
}

/**
 * 後追いを止める／再開する（状態は変えない）。止めると、まだ送っていない声かけメールも送らない。
 * 記録は inquiries.followups（{ stopped_at }）に残すので、表の形は変えない。
 */
export async function setFollowupsStopped(leadId: string, stop: boolean, deps: Deps): Promise<boolean> {
  const lead = await deps.store.getLead(leadId);
  if (!lead || isDeletedLead(lead) || followupsStopped(lead) === stop) return false;
  const now = deps.now();
  const { stopped_at: _drop, ...rest } = lead.followups ?? {};
  await deps.store.updateLead(leadId, { followups: stop ? { ...rest, stopped_at: now.toISOString() } : rest }, now);
  if (stop) {
    for (const j of await deps.store.jobsForLead(leadId)) {
      if ((j.kind === 'followup_email' || j.kind === 'step_mail') && (j.status === 'pending' || j.status === 'failed')) {
        await deps.store.updateJob(j.id, { status: 'skipped', last_error: '担当者が後追いを停止' }, now);
      }
    }
  }
  return true;
}

/** 申込を削除する（論理削除）。データ・状態・元の受付は消さず、一覧から外して後追いを止める。削除済み一覧から戻せる */
export async function deleteLead(leadId: string, by: string | null, deps: Deps): Promise<boolean> {
  const lead = await deps.store.getLead(leadId);
  if (!lead || isDeletedLead(lead)) return false;
  const now = deps.now();
  await deps.store.updateLead(leadId, { followups: { ...(lead.followups ?? {}), deleted: { at: now.toISOString(), by } } }, now);
  for (const j of await deps.store.jobsForLead(leadId)) {
    if ((j.kind === 'followup_email' || j.kind === 'step_mail' || j.kind === 'digest') && (j.status === 'pending' || j.status === 'failed')) {
      await deps.store.updateJob(j.id, { status: 'skipped', last_error: '削除したため送らない' }, now);
    }
  }
  return true;
}

/** 削除した申込を戻す（状態は削除前のまま。止めた後追いは自動では再開しない） */
export async function restoreLead(leadId: string, deps: Deps): Promise<boolean> {
  const lead = await deps.store.getLead(leadId);
  if (!lead || !isDeletedLead(lead)) return false;
  const { deleted: _drop, ...rest } = lead.followups ?? {};
  await deps.store.updateLead(leadId, { followups: rest }, deps.now());
  return true;
}

/** 元の受付（appraisal_requests など）の状態が変わったとき、一元管理の状態も進める（後戻りはしない。終了は常に反映） */
export async function syncStatusByRef(table: string, id: string, status: LeadStatus, deps: Deps): Promise<boolean> {
  if (!(await deps.store.ready().catch(() => false))) return false;
  const lead = await deps.store.findLeadByRef(table, id);
  if (!lead) return false;
  if (RANK[status] < RANK[lead.status] && OPEN_STATUSES.includes(status)) return false;
  return setLeadStatus(lead.id, status, deps);
}

// ── 後追い ───────────────────────────────────────────────────────────

/**
 * 状態に応じた後追い（毎朝の cron から）。
 * - 未対応（new）のまま前の営業日以前 → 社内へ「未対応」
 * - 連絡済み・査定中のまま3日 → 社内へ「対応が止まっている」
 * - 査定額提示（quoted）から2日・5日 → 申込者へ声かけメール（各1回）、7日 → 社内へ「返信待ち」
 * - 成約・見送り・完了になったら対象外（送っていない後追いも止める）
 */
export async function runFollowups(deps: Deps, since?: Date): Promise<{ ready: boolean; digest: number; followups: number; due?: Awaited<ReturnType<typeof processDue>> }> {
  if (!(await deps.store.ready().catch(() => false))) return { ready: false, digest: 0, followups: 0 };
  const now = deps.now();
  const { startUtc, date } = jstParts(now);
  const items: DigestItem[] = [];
  let followups = 0;
  // 車買取の声かけはステップメール（提示から2日・5日）に任せる（二重に送らない）。
  // また、ステップメールを始める前に提示した案件には声かけもしない（止まっていた定期処理が動き出したときに、過去の案件へまとめて送らないため）。
  // 設定を確かめられないときは、お客様へは送らない（社内リマインドは続ける）
  const step = deps.step ? await deps.step.config().catch(() => null) : undefined;
  const mayFollow = (l: Lead) => !(since && Date.parse(l.status_at) < since.getTime()) && (step === undefined || (!!step && !(step.on && l.kind === 'kaitori') && Date.parse(l.status_at) >= Date.parse(step.since)));
  for (const l of await deps.store.listLeads(OPEN_STATUSES, 500)) {
    if (blockedMark(l)) continue; // ブロック済みの相手には声かけしない・社内リマインドにも出さない
    const elapsed = (now.getTime() - new Date(l.status_at).getTime()) / DAY;
    const base = { case_id: l.case_id, name: l.name, summary: l.summary, status: l.status, days: Math.floor(elapsed) };
    if (l.status === 'new' && new Date(l.created_at) < startUtc) items.push({ ...base, reason: '未対応' });
    else if ((l.status === 'contacted' || l.status === 'in_review') && elapsed >= 3) items.push({ ...base, reason: '対応が止まっている' });
    else if (l.status === 'quoted') {
      // 担当者が「後追いを止める」を押した案件には、お客様への声かけメールを送らない（社内リマインドは続ける）
      let rec = { ...(l.followups ?? {}) };
      for (const [step, d] of [['q2', 2], ['q5', 5]] as const) {
        if (elapsed >= d && l.email_norm && !followupsStopped(l) && mayFollow(l)) {
          const j = await deps.store.enqueue({ lead_id: l.id, kind: 'followup_email', dedupe_key: `followup:${step}:${l.id}:${l.status_at}`, payload: { step, to: l.email_norm } }, now);
          // 2日目・5日目が同じ日に重なっても、両方の記録が残るように積み上げる
          if (j) { followups++; rec = { ...rec, [step]: now.toISOString() }; await deps.store.updateLead(l.id, { followups: rec }, now); }
        }
      }
      if (elapsed >= 7) items.push({ ...base, reason: '返信待ち（査定額の提示から7日）' });
    }
  }
  let digest = 0;
  if (items.length && isBusinessDay(now)) {
    const j = await deps.store.enqueue({ lead_id: null, kind: 'digest', dedupe_key: `digest:${date}`, payload: { text: digestText(items, `${deps.tx.site()}/admin/inquiries`) } }, now);
    if (j) digest = items.length;
  }
  const due = await processDue(deps, 100, since);
  return { ready: true, digest, followups, due };
}

// ── 本番の依存 ───────────────────────────────────────────────────────

export async function liveDeps(): Promise<Deps> {
  const { SupabaseStore } = await import('@/lib/leads/store');
  const { auditSink } = await import('@/lib/leads/audit');
  const { SupabaseBlockStore } = await import('@/lib/leads/blocks');
  const { liveStepEnv } = await import('@/lib/step-mail/live');
  return { step: liveStepEnv(), store: new SupabaseStore(), tx: liveTransport, now: () => new Date(), audit: auditSink, blocks: new SupabaseBlockStore() };
}

/** 管理画面の操作から、一元管理の状態を進める（ベストエフォート・失敗しても元の操作は止めない） */
export async function syncInquiryStatus(table: string, id: string, status: LeadStatus): Promise<void> {
  try { await syncStatusByRef(table, id, status, await liveDeps()); }
  catch (e) { console.error('[inquiry] 状態の同期に失敗:', e instanceof Error ? e.message : e); }
}

/** 廃車買取の状態 → 一元管理の状態 */
export const HAISHA_TO_LEAD: Record<string, LeadStatus> = {
  pending: 'new', assessing: 'in_review', arranged: 'won', picked_up: 'won', paid: 'closed', erased: 'closed', refunded: 'closed', cancelled: 'lost',
};

// ── ブロック ─────────────────────────────────────────────────────────

export type RegisterBlockResult = {
  blocks: { kind: BlockKind; value: string; created: boolean }[];
  /** 選んだが申込に値が無い・フリーメール等で登録しなかったもの */
  skipped: { kind: BlockKind; reason: string }[];
  statusChanged: boolean;
};

/**
 * 申込からブロックを登録する（管理画面の確認画面から）。
 * - 対象の値は申込の連絡先から作る（画面から送られた値は使わない）。
 * - この申込に「ブロック登録済み」の印を付け、まだ送っていない連絡（自動返信の再送・後追い等）を止める。
 * - status を渡すと、申込を見送り／完了にする（申込は消さない）。
 */
export async function registerBlock(
  leadId: string, kinds: BlockKind[],
  opts: { reason: string | null; status: 'lost' | 'closed' | null; by: string | null },
  deps: Deps,
): Promise<RegisterBlockResult | null> {
  if (!deps.blocks) throw new Error('ブロックの保存先がありません');
  const lead = await deps.store.getLead(leadId);
  if (!lead) return null;
  const now = deps.now();
  const choices = blockChoices(lead);
  const out: RegisterBlockResult = { blocks: [], skipped: [], statusChanged: false };
  let first: InquiryBlock | null = null;
  for (const kind of [...new Set(kinds)]) {
    const c = choices.find((x) => x.kind === kind);
    if (!c || !c.value || c.disabled) { out.skipped.push({ kind, reason: c?.disabled ?? '対象がありません' }); continue; }
    const r = await deps.blocks.add({ kind, value: c.value, reason: opts.reason, source_lead_id: lead.id, source_case_id: lead.case_id, created_by: opts.by }, now);
    first ??= r.block;
    out.blocks.push({ kind, value: c.value, created: r.created });
  }
  if (!first) return out;
  if (!blockedMark(lead)) {
    const mark: BlockedMark = { block_id: first.id, kind: first.kind, value: first.value, at: now.toISOString(), via: 'registered' };
    await deps.store.updateLead(lead.id, { followups: { ...(lead.followups ?? {}), blocked: mark } }, now);
  }
  for (const j of await deps.store.jobsForLead(lead.id)) {
    if (j.status === 'pending' || j.status === 'failed' || j.status === 'dead') {
      await deps.store.updateJob(j.id, { status: 'skipped', last_error: 'ブロックしたため送らない' }, now);
    }
  }
  if (opts.status) out.statusChanged = await setLeadStatus(lead.id, opts.status, deps);
  return out;
}

/** ブロックを解除する（これから届く申込はふだんどおり受け付ける。すでに見送りにした申込の状態は変えない） */
export async function releaseBlock(blockId: string, by: string | null, deps: Deps): Promise<boolean> {
  if (!deps.blocks) throw new Error('ブロックの保存先がありません');
  return deps.blocks.release(blockId, by, deps.now());
}
