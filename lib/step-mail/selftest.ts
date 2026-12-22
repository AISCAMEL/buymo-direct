// 自己点検：メモリの中だけで「導線テスト」の案件を申込から完了まで動かし、送る・送らないの判定を確かめる。
// DB には何も書かず、外への送信もしない（偽物の送り先で数えるだけ）。本番の環境で動くことの確認に使う。
import { NO_FACTS, dealOwner, ownsDeal, signDealToken, verifyDealToken, type DealContract } from '@/lib/deal/core';
import { moveDealStage } from '@/lib/deal/admin';
import { setLeadStatus, type Deps } from '@/lib/leads/pipeline';
import { MemoryStore } from '@/lib/leads/store';
import type { Transport } from '@/lib/leads/transport';
import { runStepMail, type StepEnv } from '@/lib/step-mail/engine';

const DAY = 86_400_000;
export type SelfCheck = { name: string; ok: boolean };

export async function runStepSelfTest(): Promise<{ ok: boolean; checks: SelfCheck[] }> {
  const checks: SelfCheck[] = [];
  const add = (name: string, ok: boolean) => { checks.push({ name, ok }); };
  let now = new Date('2030-01-07T01:00:00Z'); // 10時（日本時間）
  const store = new MemoryStore();
  const mails: { to: string; subject: string; html: string }[] = [];
  const tx: Transport = {
    async email(to, subject, html) { mails.push({ to, subject, html }); return { ok: true }; },
    opsEmail: () => null, slackConfigured: () => false, async slack() { return { ok: true }; }, gasConfigured: () => false, async gas() { return { ok: true }; }, async line() { return { ok: true }; }, site: () => 'https://buymo.me',
  };
  let contract: DealContract | null = null;
  const env: StepEnv = {
    config: async () => ({ on: true, reason: null, since: '2030-01-01T00:00:00Z', cap: 50 }),
    owner: async (l) => dealOwner(l, null), contracts: async (ls) => new Map(contract ? ls.map((l) => [l.id, contract!] as const) : []),
    facts: async () => ({ ...NO_FACTS, contract }), board: async () => null,
    links: () => ({ deal: 'https://buymo.me/deal/x', status: 'https://buymo.me/status', stop: 'https://buymo.me/mail-stop/x', stopPost: 'https://buymo.me/api/deal/stop' }),
  };
  const deps: Deps = { store, tx, now: () => now, step: env };
  // 宛先は自己点検の中だけの架空のもの（メモリの中で数えるだけで、送信しない）
  const lead = await store.createLead({ kind: 'kaitori', name: '自己点検', phone_norm: '09000000000', email_norm: 'selftest@selftest.buymo.me', user_id: null, summary: '見本の車', refs: [] }, now);
  const run = () => runStepMail(deps, env);
  const at = (ms: number) => { now = new Date(now.getTime() + ms); };

  add('申込の当日は送らない', (await run()).sent === 0);
  at(DAY);
  add('ドライランは送らない', (await runStepMail(deps, env, { dry: true })).targets === 1 && mails.length === 0);
  add('申込の翌日に1通', (await run()).sent === 1 && mails.length === 1);
  add('同じ内容を繰り返さない', (await run()).sent === 0 && mails.length === 1);
  at(12 * 3600_000);
  add('夜間は送らない', (await run()).mode === 'night');
  at(12 * 3600_000);
  await setLeadStatus(lead.id, 'quoted', deps);
  at(DAY);
  add('段階が進むと前の段階のメールは止まる', (await run()).sent === 0);
  at(DAY);
  add('提示から2日に1通', (await run()).sent === 1);
  at(DAY);
  for (const [stage, label] of [['contract', '契約'], ['handover', '引渡し'], ['payment', '支払い']] as const) {
    const l = (await store.getLead(lead.id))!;
    await moveDealStage(deps, lead.id, l.updated_at, stage);
    if (stage === 'handover') contract = null;
    add(`${label}の段階で1通`, (await run()).sent === 1);
    at(DAY);
  }
  const last = (await store.getLead(lead.id))!;
  await moveDealStage(deps, lead.id, last.updated_at, 'done');
  add('完了の日にお礼を1通', (await run()).sent === 1);
  at(DAY);
  add('完了後はそれ以上送らない', (await run()).sent === 0 && (await run()).skipped.sent === 1);
  add('文面に連絡先・専用画面・配信停止がある', mails.every((m) => m.html.includes('050-1721-5674') && m.html.includes('/deal/') && m.html.includes('/mail-stop/')));
  const t = signDealToken('view', 'a', 'x@y.jp', 's', new Date(now.getTime() + DAY));
  add('ほかの人・ほかの案件・期限切れでは開けない', verifyDealToken(t, 'view', 'a', 'x@y.jp', 's', now) === 'ok' && verifyDealToken(t, 'view', 'b', 'x@y.jp', 's', now) === 'bad'
    && verifyDealToken(t, 'stop', 'a', 'x@y.jp', 's', now) === 'bad' && verifyDealToken(t, 'view', 'a', 'x@y.jp', 's', new Date(now.getTime() + 2 * DAY)) === 'expired' && !ownsDeal({ userId: 'u1', email: null }, { id: 'u2' }));
  return { ok: checks.every((c) => c.ok), checks };
}
