// 自動返信は「申込1回ごとに必ず1通」。同じメールアドレスで続けて申し込んでも、保存や送信が一度失敗しても、届く・気づけること。
// 送信はすべて偽物（記録するだけ）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../lib/leads/store';
import { AUTOREPLY_MAX_PER_HOUR, intakeLead, type Deps } from '../lib/leads/pipeline';
import type { Transport } from '../lib/leads/transport';
import type { LeadInput, LeadKind } from '../lib/leads/types';
import { sendEmail } from '../lib/email';

const TO = 'taro@example.test';
function setup(o: { fail?: number } = {}) {
  const mails: { to: string; subject: string }[] = []; const slack: string[] = [];
  let fail = o.fail ?? 0; let seq = 0;
  const tx: Transport = {
    async email(to, subject) { if (to === TO && fail > 0) { fail--; return { ok: false, error: 'Resend 500' }; } mails.push({ to, subject }); return { ok: true }; },
    opsEmail: () => 'ops@example.test', slackConfigured: () => true,
    async slack(p) { slack.push(JSON.stringify(p)); return { ok: true }; },
    gasConfigured: () => true,
    async gas(b) { return { ok: true, data: { ok: true, id: b.type === 'case' ? `CS-${++seq}` : undefined } }; },
    async line() { return { ok: true }; }, site: () => 'https://buymo.test',
  };
  return { tx, slack, mine: () => mails.filter((m) => m.to === TO) };
}
const input = (kind: LeadKind, id: string | null, entry: string, over: Partial<LeadInput> = {}): LeadInput => ({
  kind, entry, name: 'テスト', phone: '09000001234', email: TO, summary: entry, lines: [], customerLines: [], ref: { table: `${kind}_t`, id }, register: kind !== 'contact', ...over,
});
const now = () => new Date('2026-12-21T22:44:00Z');
const quiet = async <T,>(fn: () => Promise<T>): Promise<{ r: T; errors: string[] }> => {
  const errors: string[] = []; const orig = console.error;
  console.error = (...a: unknown[]) => { errors.push(a.map(String).join(' ')); };
  try { return { r: await fn(), errors }; } finally { console.error = orig; }
};

test('先に申し込んだ人が数分おきに4経路から再申込しても、4通とも自動返信が届く', async () => {
  const s = setup(); const store = new MemoryStore(); const deps: Deps = { store, tx: s.tx, now };
  await intakeLead(input('kaitori', 'a1', 'サイトの正式査定'), deps);
  await intakeLead(input('contact', 'c1', 'お問い合わせフォーム'), deps);
  await intakeLead(input('haisha', 'h1', '廃車買取LP'), deps);
  assert.equal(s.mine().length, 3);
  for (const x of [input('kaitori', 'a2', '買取LP'), input('haisha', 'h2', '廃車買取LP'), input('kaitori', 'a3', 'サイトの正式査定'), input('contact', 'c2', 'お問い合わせフォーム')]) {
    const r = await intakeLead(x, deps);
    assert.equal(r.duplicate, true); assert.equal(r.mail, 'sent'); assert.ok(r.caseId);
  }
  assert.equal(s.mine().length, 7);
  assert.equal(store.leads.length, 3, '案件は種類ごとに1件のまま');
  assert.equal(new Set(s.mine().map((m) => m.subject)).size, 7, '件名に回数が入り、メールソフトで1つに重ならない');
});

test('同じ受付（同じID）が二重に届いても、自動返信は1通だけ', async () => {
  const s = setup(); const deps: Deps = { store: new MemoryStore(), tx: s.tx, now };
  await intakeLead(input('kaitori', 'a1', '買取LP'), deps);
  const r = await intakeLead(input('kaitori', 'a1', '買取LP'), deps);
  assert.equal(s.mine().length, 1); assert.equal(r.mail, 'sent');
});

test('同時に届いた再申込も、それぞれに自動返信を送る', async () => {
  const s = setup(); const deps: Deps = { store: new MemoryStore(), tx: s.tx, now };
  await intakeLead(input('kaitori', 'a0', '買取LP'), deps);
  await Promise.all(['a1', 'a2', 'a3'].map((id) => intakeLead(input('kaitori', id, '買取LP'), deps)));
  assert.equal(s.mine().length, 4);
});

test('再申込の自動返信が失敗したら、画面・Slack とも「送信済み」とは出さない', async () => {
  const s = setup(); const deps: Deps = { store: new MemoryStore(), tx: s.tx, now };
  await intakeLead(input('kaitori', 'a1', '買取LP'), deps);
  const s2 = setup({ fail: 1 }); deps.tx = s2.tx;
  const { r } = await quiet(() => intakeLead(input('kaitori', 'a2', '買取LP'), deps));
  assert.equal(r.mail, 'delayed');
  assert.ok(s2.slack.length === 1 && !/自動返信メール送信済み/.test(s2.slack[0]));
});

test('メール未入力なら none、保存先が壊れていても自動返信は送り、ログに残す', async () => {
  const s = setup(); const store = new MemoryStore(); const deps: Deps = { store, tx: s.tx, now };
  assert.equal((await intakeLead(input('kaitori', 'a1', '買取LP', { email: null }), deps)).mail, 'none');
  store.findOpen = async () => { throw new Error('db down'); };
  const { r, errors } = await quiet(() => intakeLead(input('haisha', 'h1', '廃車買取LP'), deps));
  assert.equal(r.mail, 'sent'); assert.equal(s.mine().length, 1);
  assert.ok(errors.some((e) => /db down/.test(e)));
});

test('送信の記録（outbox）だけが失敗しても、自動返信は送る', async () => {
  const s = setup(); const store = new MemoryStore();
  store.enqueue = async () => { throw new Error('insert failed'); };
  const { r, errors } = await quiet(() => intakeLead(input('contact', 'c1', 'お問い合わせ'), { store, tx: s.tx, now }));
  assert.equal(r.mail, 'sent'); assert.equal(s.mine().length, 1); assert.ok(errors.length > 0);
});

test('同じ案件への大量送信は止め、ログに残す', async () => {
  const s = setup(); const deps: Deps = { store: new MemoryStore(), tx: s.tx, now };
  const { errors } = await quiet(async () => { for (let i = 0; i < AUTOREPLY_MAX_PER_HOUR + 3; i++) await intakeLead(input('contact', `c${i}`, 'お問い合わせ'), deps); });
  assert.equal(s.mine().length, AUTOREPLY_MAX_PER_HOUR);
  assert.ok(errors.some((e) => /自動返信を止めました/.test(e)));
});

test('sendEmail：混雑（429）は同じ冪等キーで送り直し、宛先の誤り（422）は送り直さない', async () => {
  const orig = globalThis.fetch; const env = { ...process.env };
  process.env.RESEND_API_KEY = 'x'; process.env.EMAIL_FROM = 'a@example.test';
  const keys: string[] = []; let codes = [429, 200];
  globalThis.fetch = (async (_u: unknown, i: RequestInit) => { keys.push((i.headers as Record<string, string>)['Idempotency-Key']); return new Response('{}', { status: codes.shift() }); }) as typeof fetch;
  try {
    assert.equal((await sendEmail({ to: TO, subject: 's', html: 'h' })).ok, true);
    assert.equal(keys.length, 2); assert.equal(keys[0], keys[1]);
    codes = [422, 200];
    assert.equal((await sendEmail({ to: TO, subject: 's', html: 'h' })).ok, false);
    assert.equal(keys.length, 3); assert.notEqual(keys[2], keys[0]);
  } finally { globalThis.fetch = orig; process.env = env; }
});
