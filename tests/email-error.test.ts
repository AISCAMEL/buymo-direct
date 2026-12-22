// メール送信の失敗理由は日本語で伝え、Resend の生メッセージを通知・画面に出さないこと。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendEmail } from '../lib/email';
import { MAIL_ERROR, mailErrorJa, resendErrorJa } from '../lib/email-error';
import { jobNote } from '../app/admin/inquiries/labels';
import { MemoryStore } from '../lib/leads/store';
import { intakeLead } from '../lib/leads/pipeline';
import type { Transport } from '../lib/leads/transport';

const RAW = '{"statusCode":422,"message":"Invalid `to` field. Please use our testing email address instead of domains like `example.com`.","name":"validation_error"}';

test('Resend の応答ごとに日本語の理由になる', () => {
  assert.equal(resendErrorJa(422, RAW), MAIL_ERROR.badTo);
  assert.equal(resendErrorJa(422, '{"message":"Invalid `from` field. The email address needs to follow the format"}'), MAIL_ERROR.sender);
  assert.equal(resendErrorJa(422, '{"message":"Missing `subject` field"}'), MAIL_ERROR.other);
  assert.equal(resendErrorJa(401), MAIL_ERROR.sender);
  assert.equal(resendErrorJa(403, 'The buymo.me domain is not verified'), MAIL_ERROR.sender);
  assert.equal(resendErrorJa(429), MAIL_ERROR.busy);
  assert.equal(resendErrorJa(503), MAIL_ERROR.down);
  assert.match(MAIL_ERROR.badTo, /架空または無効/);
});

test('以前の記録に残る英語のエラーも、管理画面では日本語にする', () => {
  assert.equal(mailErrorJa(`Resend 422: ${RAW.slice(0, 200)}`), MAIL_ERROR.badTo);
  assert.equal(jobNote({ kind: 'autoreply_email', last_error: `Resend 422: ${RAW}` }), MAIL_ERROR.badTo);
  assert.equal(mailErrorJa('宛先なし'), '宛先なし');
});

test('sendEmail は生メッセージを返さず、ログにだけ残す', async () => {
  const env = { ...process.env }; const f = globalThis.fetch; const log = console.error; const logs: string[] = [];
  process.env.RESEND_API_KEY = 'x'; process.env.EMAIL_FROM = 'noreply@buymo.me';
  globalThis.fetch = (async () => new Response(RAW, { status: 422 })) as typeof fetch;
  console.error = (...a: unknown[]) => { logs.push(a.join(' ')); };
  try {
    assert.deepEqual(await sendEmail({ to: 'test@example.com', subject: 's', html: 'h' }), { ok: false, error: MAIL_ERROR.badTo });
    assert.ok(logs.some((l) => l.includes('Resend 422')));
  } finally { globalThis.fetch = f; console.error = log; process.env = env; }
});

test('自動返信に失敗した申込の社内通知（Slack）に、日本語の理由が載る', async () => {
  const slack: string[] = []; const log = console.error; console.error = () => {};
  const tx: Transport = {
    async email(to) { return to === 'ops@buymo.me' ? { ok: true } : { ok: false, error: `Resend 422: ${RAW}` }; },
    opsEmail: () => 'ops@buymo.me', slackConfigured: () => true,
    async slack(p) { slack.push(JSON.stringify(p)); return { ok: true }; },
    gasConfigured: () => false, async gas() { return { ok: true }; }, async line() { return { ok: true }; }, site: () => 'https://buymo.me',
  };
  try {
    await intakeLead({ kind: 'contact', entry: 'お問い合わせ', name: 'テスト', phone: null, email: 'taro@gmail.com', summary: 's', lines: [], customerLines: [], ref: { table: 't', id: '1' }, register: false }, { store: new MemoryStore(), tx, now: () => new Date('2026-12-22T00:00:00Z') });
  } finally { console.error = log; }
  assert.equal(slack.length, 1);
  assert.ok(slack[0].includes(MAIL_ERROR.badTo), slack[0]);
  assert.doesNotMatch(slack[0], /Resend|validation_error/);
});
