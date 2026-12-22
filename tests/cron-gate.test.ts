// CRON_SECRET を入れても、動くのはステップメールだけ。各ルートを実際に呼んで確かめる（通信はすべて偽物で、回数を数える）。
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { CRON_JOBS, CRON_JOB_IDS, cronJobEnabled, type CronJobId } from '../lib/cron-gate';
import { cronStart, cronStartKey } from '../lib/cron-start';

const KEY = 'test-cron-key'; const ALERT = 'test-alert-key';
let calls: string[] = [];
let reply: (url: string, init?: RequestInit) => Response = () => Response.json({ ok: true });
globalThis.fetch = (async (u: RequestInfo | URL, init?: RequestInit) => { const url = u instanceof Request ? u.url : String(u); calls.push(url); return reply(url, init); }) as typeof fetch;

beforeEach(() => {
  calls = []; reply = () => Response.json({ ok: true });
  process.env.CRON_SECRET = KEY; process.env.ALERT_CRON_SECRET = ALERT;
  delete process.env.CRON_ENABLED_JOBS; delete process.env.MODELS_CRON_SECRET;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://db.buymo.test'; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'x'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'x';
});

type Handler = (r: NextRequest) => Promise<Response>;
const load = async (path: string) => (await import(`../app${path}/route`)) as { GET: Handler; POST?: Handler };
const req = (path: string, headers: Record<string, string> = {}, method = 'GET') => new NextRequest(`https://buymo.test${path}`, { headers, method });
const bearer = { authorization: `Bearer ${KEY}` };
const OTHERS = CRON_JOB_IDS.filter((id) => id !== 'step-mail');

test('既定で動くのはステップメールだけ。名前を書いたものだけ動き、「全部」の書き方はない', () => {
  const on = (v?: string) => CRON_JOB_IDS.filter((id) => cronJobEnabled(id, { CRON_ENABLED_JOBS: v }));
  for (const v of [undefined, '', ' ', ',', 'all', '*', 'true', '1', 'daily', 'kaitori', 'GENERATE-COLUMN']) assert.deepEqual(on(v), ['step-mail'], String(v));
  assert.deepEqual(on(' monitor , kaitori-remind'), ['step-mail', 'monitor', 'kaitori-remind']);
});

test('止めてある処理は、正しい秘密鍵で呼んでも何もしない（DB・AI・外部への通信0回）', async () => {
  for (const id of OTHERS) {
    const { path } = CRON_JOBS[id];
    const m = await load(path);
    const q = '?scope=live&dry=0&force=1&weekly=1&wait=1&followups=1';
    const tries: [string, Handler, NextRequest][] = [['bearer', m.GET, req(path + q, bearer)], ['secret', m.GET, req(`${path}${q}&secret=${ALERT}`)]];
    if (m.POST) tries.push(['post', m.POST, req(path + q, bearer, 'POST')]);
    for (const [how, run, r] of tries) {
      const res = await run(r);
      const body = await res.json();
      assert.deepEqual([res.status, body.skipped, body.job], [200, true, id], `${id} ${how}`);
    }
    assert.deepEqual(calls, [], id);
  }
});

test('鍵なし・違う鍵・鍵が未設定のときは、どの定期処理も動かない', async () => {
  // 管理者のログインでも動かせる4つは、ログインの確認（next の cookies）がここでは使えないので、鍵の判定だけを見る
  const admin: CronJobId[] = ['monitor', 'listing-check', 'generate-column', 'carmel-sync'];
  const paths = ['/api/cron/daily', ...CRON_JOB_IDS.filter((id) => !admin.includes(id)).map((id) => CRON_JOBS[id].path)];
  const check = async (h: Record<string, string>, q = '') => { for (const p of paths) assert.equal((await (await load(p)).GET(req(p + q, h))).status, 401, p); };
  await check({});
  await check({ authorization: 'Bearer wrong' }, '?secret=wrong');
  delete process.env.CRON_SECRET; delete process.env.ALERT_CRON_SECRET;
  for (const a of ['Bearer undefined', 'Bearer ', 'Bearer']) await check({ authorization: a }, '?secret=');
  assert.deepEqual(calls, []);
});

test('毎日のまとめ処理が呼ぶのはステップメールだけ。1つ足せば、その1つだけ増える', async () => {
  const { GET } = await load('/api/cron/daily');
  const body = await (await GET(req('/api/cron/daily', bearer))).json();
  assert.deepEqual(calls, ['https://buymo.test/api/cron/step-mail']);
  assert.equal(body.ran, 1);
  assert.equal(body.stopped.length, 12);
  calls = []; process.env.CRON_ENABLED_JOBS = 'inquiries';
  await GET(req('/api/cron/daily', bearer));
  assert.deepEqual(calls, ['https://buymo.test/api/cron/inquiries', 'https://buymo.test/api/cron/step-mail']);
});

test('足し忘れを防ぐ：vercel.json の定期処理と、CRON_SECRET で動くルートは、すべて一覧にある', () => {
  const known = new Set<string>([...CRON_JOB_IDS.map((id) => CRON_JOBS[id].path), '/api/cron/daily']);
  const { crons } = JSON.parse(readFileSync('vercel.json', 'utf8')) as { crons: { path: string }[] };
  for (const c of crons) assert.ok(known.has(c.path), c.path);
  // 定期処理ではないもの：voice/outbound（電話の発信。どこからも自動では呼ばれない）・deal/health（鍵の有無だけを返す）
  const notCron = new Set(['/api/voice/outbound', '/api/deal/health']);
  for (const f of readdirSync('app/api', { recursive: true, encoding: 'utf8' }).filter((x) => x.endsWith('route.ts'))) {
    const path = `/api/${f.replace(/\/route\.ts$/, '')}`;
    if (/process\.env\.\w*CRON_SECRET/.test(readFileSync(`app/api/${f}`, 'utf8')) || path.startsWith('/api/cron/')) assert.ok(known.has(path) || notCron.has(path), path);
  }
  for (const w of readdirSync('.github/workflows')) assert.doesNotMatch(readFileSync(`.github/workflows/${w}`, 'utf8'), /^\s*schedule:/m, w);
});

test('開始日時は定期処理ごとに記録する：あとから動かした処理は、動かした日からの分だけ', async () => {
  const db = new Map<string, unknown>();
  reply = (url, init) => {
    if (init?.method === 'POST') { const r = JSON.parse(String(init.body)); for (const x of [r].flat()) if (!db.has(x.key)) db.set(x.key, x.value); return new Response(null, { status: 201 }); }
    const key = new URL(url).searchParams.get('key')!.replace(/^eq\./, '');
    return Response.json(db.has(key) ? [{ value: db.get(key) }] : []);
  };
  const a = new Date('2027-01-01T01:00:00Z'); const b = new Date('2027-03-01T01:00:00Z');
  assert.equal((await cronStart('step-mail', a)).getTime(), a.getTime());
  assert.equal((await cronStart('inquiries', b)).getTime(), b.getTime(), 'ステップメールの開始日時を使い回さない');
  assert.equal((await cronStart('step-mail', b)).getTime(), a.getTime(), '一度記録したら変わらない');
  assert.deepEqual([...db.keys()], ['cron_started_at', 'cron_started_at:inquiries']);
  assert.equal(new Set(CRON_JOB_IDS.map(cronStartKey)).size, CRON_JOB_IDS.length);
});
