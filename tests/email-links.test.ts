// 通知メールのリンク：HTML 版は buymo.me の絶対URL、テキスト版は同じURLを単独の行に出す。送信は偽物（実際には送らない）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendEmail } from '../lib/email';
import { htmlToText } from '../lib/email-text';
import { mailSiteUrl } from '../lib/site-url';
import { opsEmail } from '../lib/leads/messages';
import { intakeLead } from '../lib/leads/pipeline';
import { MemoryStore } from '../lib/leads/store';
import { liveTransport, type Transport } from '../lib/leads/transport';

const ID = 'd8ac97ee-f953-4537-910e-ef552536e2bb';
const hrefs = (html: string) => [...html.matchAll(/<a\b[^>]*href="([^"]*)"/g)].map((m) => m[1]);

/** 決まった環境変数・偽の Resend で動かし、送ろうとした中身を返す */
async function withMail(site: string | undefined, run: () => Promise<unknown>): Promise<{ to: string[]; html: string; text: string }[]> {
  const set = { NEXT_PUBLIC_SITE_URL: site, RESEND_API_KEY: 'test', EMAIL_FROM: 'BUYMO <noreply@example.test>', OPS_EMAIL: 'ops@example.test' };
  const before = Object.fromEntries(Object.keys(set).map((k) => [k, process.env[k]]));
  const apply = (o: Record<string, string | undefined>) => { for (const [k, v] of Object.entries(o)) if (v === undefined) delete process.env[k]; else process.env[k] = v; };
  const realFetch = globalThis.fetch;
  const out: { to: string[]; html: string; text: string }[] = [];
  apply(set);
  globalThis.fetch = (async (_u: unknown, init: { body: string }) => { out.push(JSON.parse(init.body)); return new Response('{}', { status: 200 }); }) as unknown as typeof fetch;
  try { await run(); } finally { globalThis.fetch = realFetch; apply(before); }
  return out;
}

test('メールのサイトURL：vercel.app・未設定・https の付け忘れは buymo.me にする', () => {
  for (const v of ['https://buymo-direct.vercel.app', 'https://buymo-direct.vercel.app/', '', 'buymo.me', undefined]) {
    assert.equal(mailSiteUrl(v ?? ''), 'https://buymo.me', String(v));
  }
  assert.equal(mailSiteUrl('https://buymo.me/'), 'https://buymo.me');
  assert.equal(mailSiteUrl('http://localhost:3000'), 'http://localhost:3000');
});

test('おまかせ出品の通知メール：「管理画面で開く」が、その申込の詳細（buymo.me）を開く', async () => {
  const store = new MemoryStore();
  const create = store.createLead.bind(store);
  store.createLead = async (l, now) => { const r = await create(l, now); r.id = ID; return r; };
  const tx: Transport = { ...liveTransport, slackConfigured: () => false, gasConfigured: () => false, gas: async () => ({ ok: true }), line: async () => ({ ok: true }) };
  const mails = await withMail('https://buymo-direct.vercel.app', () => intakeLead({
    kind: 'contact', entry: 'おまかせ出品の申込', name: 'テスト', phone: '09000000000', email: null, userId: null,
    summary: 'おまかせ出品：トヨタ プリウス', lines: ['お車：トヨタ プリウス'], customerLines: [], internalNotes: null,
    ref: { table: 'ops_applications', id: 'a1' }, register: false, source: 'おまかせ出品の申込フォーム',
  }, { store, tx, now: () => new Date('2026-12-29T06:00:00Z') }));
  const m = mails.find((x) => x.to[0] === 'ops@example.test')!;
  const url = `https://buymo.me/admin/inquiries/${ID}`;
  assert.deepEqual(hrefs(m.html), [url]);
  assert.match(m.html, /<a [^>]*>管理画面で開く<\/a>/);
  const lines = m.text.split('\n');
  assert.equal(lines[lines.indexOf('管理画面で開く') + 1], url, 'URL だけの行');
  assert.ok(lines.includes('入口：おまかせ出品の申込'));
});

test('写真のURLもリンクになり、テキスト版では1行ずつ出る', () => {
  const photos = ['https://x.test/a.jpg?w=1&h=2', 'https://x.test/b.jpg'];
  const { html } = opsEmail({ kind: 'kaitori', entry: 'LP', name: 'テスト', customerLines: [], phone: null, email: null, summary: 's', lines: ['備考：<b>https://evil.test</b>'], internalNotes: null, source: null, photos }, { case_id: 'WB-1', entries: 1 }, 'https://buymo.me/admin/inquiries');
  assert.deepEqual(hrefs(html), ['https://x.test/a.jpg?w=1&amp;h=2', photos[1], 'https://buymo.me/admin/inquiries']);
  const lines = htmlToText(html).split('\n');
  for (const p of photos) assert.ok(lines.includes(p));
  assert.ok(lines.includes('備考：<b>https://evil.test</b>'));
});

test('すべてのメールにテキスト版が付き、リンクは単独の行になる', async () => {
  const [m] = await withMail('https://buymo.me', () => sendEmail({ to: 'a@example.test', subject: 's', html: '<div><h2>題</h2><p>本文 &amp; 続き<br>2行目</p><p>詳しくは<a style="x" href="https://buymo.me/x?a=1&amp;b=2">こちら</a>です</p><a href="tel:0501">電話</a></div>' }));
  assert.equal(m.text, '題\n本文 & 続き\n2行目\n詳しくは\nこちら\nhttps://buymo.me/x?a=1&b=2\nです\n電話');
});
