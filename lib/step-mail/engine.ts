// ステップメールの実行。計画（だれに何を送るか）と送信を分け、計画だけを見る「ドライラン」では何も書き込まず送らない。
// 送信は既存の仕組み（inquiry_outbox：記録・再送・二重防止）を使い、送る直前にもう一度、対象かどうかを確かめる。
import type { InquiryBlock } from '@/lib/leads/blocks';
import { hasOptedOut, processJob, type Deps } from '@/lib/leads/pipeline';
import type { SendResult } from '@/lib/leads/transport';
import type { Job, Lead } from '@/lib/leads/types';
import { buildDealView, jstDate, type DealContract, type DealFacts, type DealOwner, type DealView } from '@/lib/deal/core';
import { dailyLimit, inSendWindow, leadSkip, nextSendTime, optoutAt, stepDecision, stepKeyOf, type Decision, type MailStage, type Skip, type StepConfig, type StepKey } from '@/lib/step-mail/core';
import { stepMail } from '@/lib/step-mail/messages';

/** DB・署名などの外側（テストでは偽物に差し替える） */
export type StepEnv = {
  config(): Promise<StepConfig>;
  owner(lead: Lead): Promise<DealOwner>;
  contracts(leads: Lead[]): Promise<Map<string, DealContract>>;
  /** 段階の判定の材料（案件ボードは含まない） */
  facts(lead: Lead, owner: DealOwner): Promise<DealFacts>;
  /** 案件ボードでの段階。確認できないときは 'error' */
  board(lead: Lead): Promise<DealFacts['board']>;
  /** お客様向けのリンク。鍵が無ければ null（送らない） */
  links(lead: Lead, issuedAt: Date): { deal: string; status: string; stop: string; stopPost: string } | null;
};

/** 1回の実行で送る数（実行時間の上限のため。残りは次の定期処理で送る） */
export const RUN_BATCH = 25;

export type PlanRow = { lead: Lead; decision: Decision; view?: DealView };

type Shared = { config: StepConfig; blocks: InquiryBlock[] | null; optouts: Set<string> };

async function loadBlocks(deps: Deps): Promise<InquiryBlock[] | null> {
  if (!deps.blocks) return [];
  try { return await deps.blocks.active(); } catch { return null; }
}
const check = (reason: string): Skip => ({ send: false, code: 'check_failed', reason });

async function decide(lead: Lead, deps: Deps, env: StepEnv, s: Shared, contract: DealContract | null, sent: Set<string>): Promise<PlanRow> {
  try {
    // 申込の記録だけで決まるものを先に見て、DB や案件ボードへの問い合わせを減らす
    const early = leadSkip(lead, { config: s.config, blocks: s.blocks, optedOut: !!lead.email_norm && s.optouts.has(lead.email_norm), contract, owner: { userId: null, email: lead.email_norm } });
    if (early) return { lead, decision: early };
    const owner = await env.owner(lead);
    const skip = leadSkip(lead, { config: s.config, blocks: s.blocks, optedOut: false, contract, owner });
    if (skip) return { lead, decision: skip };
    const now = deps.now();
    const facts = { ...(await env.facts(lead, owner)), board: null as DealFacts['board'] };
    const view = buildDealView(lead, facts, now);
    const decision = stepDecision(lead, { config: s.config, owner, facts, view, sent, now });
    if (!decision.send) return { lead, view, decision };
    // 送る相手だけ、案件ボード（外部）で段階が先に進んでいないかを確かめる
    facts.board = await env.board(lead).catch(() => 'error' as const);
    return { lead, view, decision: stepDecision(lead, { config: s.config, owner, facts, view, sent, now }) };
  } catch (e) {
    console.error('[step-mail] 判定に失敗:', e instanceof Error ? e.message : e);
    return { lead, decision: check('案件の確認に失敗（次回にもう一度）') };
  }
}

/** 計画：すべての車買取の案件について、送る／送らない（理由）を出す。書き込み・送信はしない */
export async function planSteps(deps: Deps, env: StepEnv, limit = 500): Promise<{ config: StepConfig; rows: PlanRow[] }> {
  const config = await env.config();
  const all = await deps.store.listLeads(null, limit);
  const leads = all.filter((l) => l.kind === 'kaitori');
  const [blocks, contracts, jobs] = await Promise.all([loadBlocks(deps), env.contracts(leads), deps.store.jobsByKind('step_mail', null, 1000)]);
  const optouts = new Set(all.filter((l) => optoutAt(l) && l.email_norm).map((l) => l.email_norm!));
  const s: Shared = { config, blocks, optouts };
  const sent = new Set(jobs.map((j) => j.dedupe_key));
  const rows: PlanRow[] = [];
  for (let i = 0; i < leads.length; i += 8) {
    rows.push(...(await Promise.all(leads.slice(i, i + 8).map((l) => decide(l, deps, env, s, contracts.get(l.id) ?? null, sent)))));
  }
  // その日の上限（同じ案件・同じ宛先は1日1通、全体の上限）
  const now = deps.now();
  const today = jobs.filter((j) => jstDate(new Date(j.sent_at ?? j.created_at)) === jstDate(now));
  const planned: Pick<Job, 'id' | 'lead_id' | 'status' | 'sent_at' | 'created_at' | 'payload'>[] = [...today];
  // 段階に入ったばかりの案内より、期限のある引渡し前日を先に送る
  const go = rows.filter((r) => r.decision.send).sort((a, b) => Number(b.decision.send && b.decision.step.key === 'eve') - Number(a.decision.send && a.decision.step.key === 'eve'));
  for (const r of go) {
    if (!r.decision.send) continue;
    const over = dailyLimit(planned, { leadId: r.lead.id, to: r.decision.to, cap: config.cap, now });
    if (over) { r.decision = over; continue; }
    planned.push({ id: `plan-${r.lead.id}`, lead_id: r.lead.id, status: 'pending', sent_at: null, created_at: now.toISOString(), payload: { to: r.decision.to } });
  }
  return { config, rows };
}

export type RunResult = { ok: boolean; mode: 'dry' | 'live' | 'off' | 'night'; reason?: string | null; targets: number; sent: number; failed: number; deferred: number; skipped: Record<string, number>; retried?: number };

/** 定期処理の本体。dry=true なら計画だけ（書き込み・送信なし） */
export async function runStepMail(deps: Deps, env: StepEnv, o: { dry?: boolean } = {}): Promise<RunResult> {
  const zero = { targets: 0, sent: 0, failed: 0, deferred: 0, skipped: {} as Record<string, number> };
  if (!(await deps.store.ready().catch(() => false))) return { ok: false, mode: 'off', reason: '申込の記録の表がありません', ...zero };
  const config = await env.config();
  if (!o.dry && !config.on) return { ok: true, mode: 'off', reason: config.reason, ...zero };
  if (!o.dry && !inSendWindow(deps.now())) return { ok: true, mode: 'night', reason: `次の送信は ${nextSendTime(deps.now()).toISOString()} 以降`, ...zero };

  let retried = 0;
  if (!o.dry) {
    // 失敗・夜間の繰り延べで残っている分を先に
    const due = (await deps.store.dueJobs(deps.now(), 200, new Date(config.since))).filter((j) => j.kind === 'step_mail');
    for (const j of due.slice(0, RUN_BATCH)) { await processJob(j, deps); retried++; }
  }
  const { rows } = await planSteps(deps, env);
  const out: RunResult = { ok: true, mode: o.dry ? 'dry' : 'live', reason: config.on ? null : config.reason, ...zero, retried };
  const targets = rows.filter((r) => r.decision.send);
  out.targets = targets.length;
  for (const r of rows) if (!r.decision.send) out.skipped[r.decision.code] = (out.skipped[r.decision.code] ?? 0) + 1;
  if (o.dry) return out;
  for (const r of targets.slice(0, RUN_BATCH)) {
    if (!r.decision.send) continue;
    const { stage, step, to } = r.decision;
    try {
      const job = await deps.store.enqueue({ lead_id: r.lead.id, kind: 'step_mail', dedupe_key: stepKeyOf(r.lead.id, stage, step.key), payload: { stage, step: step.key, to } }, deps.now());
      if (!job) continue; // ほかの処理が先に作った
      const st = await processJob(job, deps);
      if (st === 'sent') out.sent++; else if (st === 'pending') out.deferred++; else if (st !== 'skipped') out.failed++;
    } catch (e) {
      out.failed++;
      console.error('[step-mail] 送信の処理に失敗:', e instanceof Error ? e.message : e);
    }
  }
  return out;
}

/** 送る直前の確認と送信（pipeline の processJob から呼ばれる。再送・管理画面の「再送」もここを通る） */
export async function sendStep(job: Job, lead: Lead, deps: Deps, env: StepEnv): Promise<SendResult> {
  const now = deps.now();
  const { stage, step, to } = job.payload as { stage: MailStage; step: StepKey; to: string };
  const config = await env.config();
  if (!config.on) return { ok: false, skipped: true, error: config.reason ?? 'ステップメールを止めています' };
  if (!inSendWindow(now)) return { ok: false, deferUntil: nextSendTime(now).toISOString(), error: '送信時間外のため、次の朝9時以降に送ります' };
  const skipped = (reason: string): SendResult => ({ ok: false, skipped: true, error: `送る対象ではなくなった（${reason}）` });
  const later = (reason: string): SendResult => ({ ok: false, deferUntil: new Date(now.getTime() + 3600_000).toISOString(), error: reason });

  if (await hasOptedOut(lead, deps.store)) return skipped('お客様が配信停止');
  const contract = (await env.contracts([lead])).get(lead.id) ?? null;
  // 自分自身（このメール）は「送信済み」に数えない
  const sent = new Set((await deps.store.jobsForLead(lead.id)).filter((j) => j.kind === 'step_mail' && j.id !== job.id).map((j) => j.dedupe_key));
  const r = await decide(lead, deps, env, { config, blocks: await loadBlocks(deps), optouts: new Set() }, contract, sent);
  if (!r.decision.send) {
    if (['board_check', 'block_check', 'check_failed'].includes(r.decision.code)) return later(r.decision.reason);
    return skipped(r.decision.reason);
  }
  if (r.decision.stage !== stage || r.decision.step.key !== step) return skipped('段階か日付が進んだ');
  if (r.decision.to !== to) return skipped('宛先が変わった');
  const today = await deps.store.jobsByKind('step_mail', new Date(now.getTime() - 86_400_000), 1000);
  const over = dailyLimit(today, { leadId: lead.id, to, cap: config.cap, now, exceptJobId: job.id });
  if (over) return { ok: false, deferUntil: nextSendTime(new Date(new Date(`${jstDate(now)}T09:00:00+09:00`).getTime() + 86_400_000)).toISOString(), error: over.reason };

  const links = env.links(lead, new Date(job.created_at));
  if (!links) return skipped('専用画面のリンクを作れない');
  const m = stepMail(r.view!, stage, step, { name: lead.name, links });
  return deps.tx.email(to, m.subject, m.html, {
    idempotencyKey: `step-mail-${job.id}`,
    headers: { 'List-Unsubscribe': `<${links.stopPost}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  });
}
