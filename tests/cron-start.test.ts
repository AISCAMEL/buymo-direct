// 定期処理を動かし始めた日の歯止め：たまっていた送信をまとめて出さない。送信はすべて偽物。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeStart } from '../lib/cron-start';
import { processDue, runFollowups, type Deps } from '../lib/leads/pipeline';
import { MemoryStore } from '../lib/leads/store';
import type { Transport } from '../lib/leads/transport';

const DAY = 86_400_000;
const SINCE = new Date('2027-01-10T00:00:00Z');

function setup() {
  const s = { now: new Date(SINCE.getTime() + 1000), mails: [] as string[] };
  const store = new MemoryStore();
  const tx: Transport = {
    async email(to) { s.mails.push(to); return { ok: true }; },
    opsEmail: () => null, slackConfigured: () => false, async slack() { return { ok: true }; }, gasConfigured: () => false, async gas() { return { ok: true }; }, async line() { return { ok: true }; }, site: () => 'https://buymo.test',
  };
  const deps: Deps = { store, tx, now: () => s.now };
  const lead = async (email: string, at: Date) => { const l = await store.createLead({ kind: 'haisha', name: 'x', phone_norm: null, email_norm: email, user_id: null, summary: '車', refs: [] }, at); l.status = 'quoted'; return l; };
  return { s, store, deps, lead };
}

test('日時の比較：前だけを止める。歯止めなし・日時なしは止めない', () => {
  assert.equal(beforeStart('2027-01-09T23:59:59Z', SINCE), true);
  assert.equal(beforeStart(SINCE.toISOString(), SINCE), false);
  assert.equal(beforeStart('2020-01-01T00:00:00Z', null), false);
  assert.equal(beforeStart(null, SINCE), false);
});

test('送信待ち：開始前に作った分は取り出さない。歯止めなし（手動・申込時）は今まで通り', async () => {
  const { store, s } = setup();
  await store.enqueue({ lead_id: null, kind: 'digest', dedupe_key: 'old', payload: {} }, new Date(SINCE.getTime() - DAY));
  await store.enqueue({ lead_id: null, kind: 'digest', dedupe_key: 'new', payload: {} }, SINCE);
  assert.deepEqual((await store.dueJobs(s.now, 10, SINCE)).map((j) => j.dedupe_key), ['new']);
  assert.equal((await store.dueJobs(s.now, 10)).length, 2);
});

test('声かけ：開始前に提示した案件には送らず、開始後に提示した案件には送る', async () => {
  const x = setup();
  await x.lead('old@mail.buymo.me', new Date(SINCE.getTime() - 3 * DAY));
  await x.lead('new@mail.buymo.me', new Date(SINCE.getTime() + 1000));
  x.s.now = new Date(SINCE.getTime() + 8 * DAY);
  await runFollowups(x.deps, SINCE); await processDue(x.deps, 100, SINCE);
  assert.ok(x.s.mails.includes('new@mail.buymo.me'));
  assert.ok(!x.s.mails.includes('old@mail.buymo.me'));
});

test('過去分がたまる定期処理は、すべて開始日時の歯止めを通る', () => {
  for (const p of ['alert-check', 'lead-campaign', 'parts-auction-close', 'cron/listing-check', 'cron/inquiries', 'cron/kaitori-remind', 'cron/seller-journey', 'cron/marketing', 'cron/step-mail'])
    assert.match(readFileSync(`app/api/${p}/route.ts`, 'utf8'), new RegExp(`await cronStart\\('${p.replace('cron/', '')}'\\)`), p);
});
