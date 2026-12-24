// 架空のメール・電話では、どの申込フォームの受付（サーバー側）でも止まり、保存も送信もしないこと。
// 実在形式の連絡先は検証を通ること。DB・DNS・メールはすべて偽物で、外部には何も送らない。
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import Module from 'node:module';
import { EMAIL_DOMAIN_ERROR, EMAIL_ERROR, PHONE_ERROR, checkEmail, checkPhone } from '../lib/appraisal-input';

const PASSED = 'VALIDATION_PASSED';
let user: { id: string; email: string; user_metadata: Record<string, string> } | null = null;
let dnsCode: string | null = null; // null＝MX あり
let touched: string[] = []; // DB・メールに触れた記録
let ip = 0;

// 検証を通ったあと最初に触れる DB で止める（＝検証は通った）
const stopDb = () => { touched.push('db'); throw new Error(PASSED); };
const readOnly = () => { const q: Record<string, unknown> = {}; for (const k of ['select', 'eq', 'in', 'limit', 'order']) q[k] = () => q; q.maybeSingle = async () => ({ data: null }); q.insert = stopDb; q.upsert = stopDb; q.update = stopDb; return q; };
const userDb = { auth: { getUser: async () => ({ data: { user } }) }, from: () => readOnly() };
const dns = async () => { if (dnsCode) throw Object.assign(new Error('dns'), { code: dnsCode }); return [{ exchange: 'mx', priority: 1 }]; };
const STUBS: Record<string, unknown> = {
  'server-only': {},
  'node:dns/promises': { resolveMx: dns, resolve4: dns, resolve6: dns },
  'next/headers': { headers: async () => new Headers({ 'x-forwarded-for': `10.0.0.${++ip}` }), cookies: async () => ({ get: () => undefined }) },
  'next/navigation': { redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); }, notFound: () => { throw new Error('404'); } },
  'next/cache': { revalidatePath: () => {}, revalidateTag: () => {}, unstable_cache: (f: unknown) => f },
  '@/lib/supabase/server': { createClient: async () => userDb },
  '@/lib/supabase/service': { createServiceClient: stopDb },
  '@supabase/supabase-js': { createClient: stopDb }, // 動的 import された service.ts の分
  '@/lib/dealer': { requireDealer: async () => ({ dealer: { role: 'owner', dealerId: 'd1' }, supabase: userDb }), getDealerForUser: async () => null, generateApiKey: () => '' },
  '@/lib/settings': { getPricingConfig: async () => (await import('../lib/pricing-config')).PRICING_DEFAULTS, getSetting: async () => null },
  '@/lib/sms': { isSmsConfigured: () => true, sendSms: async () => { touched.push('sms'); return { ok: true }; } },
};
type Loader = { _load: (r: string, ...a: unknown[]) => unknown };
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db.invalid', SUPABASE_SERVICE_ROLE_KEY: 'x' });
const orig = (Module as unknown as Loader)._load;
(Module as unknown as Loader)._load = function (r, ...a) {
  const parent = (a[0] as { filename?: string } | undefined)?.filename ?? '';
  if (r in STUBS && !parent.includes('node_modules')) return STUBS[r];
  return orig.call(this, r, ...a);
};
globalThis.fetch = (async () => { touched.push('fetch'); throw new Error('テストでは外部へ送らない'); }) as typeof fetch;

type Contact = { email: string; phone: string };
type Out = { error: string } | { passed: true };
const GOOD: Contact = { email: 'taro.yamada@gmail.com', phone: '090-3210-8765' };
const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
/** 呼び出しの結果を「止まった理由」か「検証を通った」にそろえる */
async function out(run: () => Promise<unknown>): Promise<Out> {
  const log = console.error; console.error = () => {};
  try {
    let r: unknown;
    try { r = await run(); } catch (e) { r = { error: (e as Error).message }; }
    if (r instanceof Response) r = await r.json();
    if (touched.length) return { passed: true };
    const x = r as { error?: string; errors?: string[]; preview?: boolean } | undefined;
    if (x?.preview) return { passed: true }; // おまかせ出品：本番以外は検証のあと保存せずに受け付ける
    return { error: x?.error ?? x?.errors?.join('\n') ?? `no error: ${JSON.stringify(r)}` };
  } finally { console.error = log; }
}
const post = (url: string, body: unknown) => new Request(`https://buymo.me${url}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.1.0.${++ip}` }, body: JSON.stringify(body) });
const lead = (source: string, wish: string) => async (c: Contact) => (await import('../app/join/actions')).submitLead(fd({ ...c, source, business_type_wish: wish, name: 'テスト', company: '会社', area: '福島県', privacy_consent: '1' }));

type Path = { name: string; run: (c: Contact) => Promise<unknown>; email?: boolean; phone?: boolean; emailRe?: RegExp; phoneRe?: RegExp; login?: 'account' | 'line' | true };
const PATHS: Path[] = [
  { name: 'FC加盟店申込（/fc）', run: lead('fc', 'dealer_franchise') },
  { name: 'FCセミナー申込', run: lead('fc-seminar', 'dealer_franchise') },
  { name: '掲載店申込（/for-shops）', run: lead('for-shops', 'dealer_listing') },
  { name: '募集（/recruit）', run: lead('recruit', 'dealer_listing') },
  { name: 'プロ希望（/join）', run: lead('join', 'pro') },
  { name: 'FC LP（/lp/fc）', run: async (c) => (await import('../app/lp/fc/apply/route')).POST(new Request('https://buymo.me/lp/fc/apply', { method: 'POST', headers: { accept: 'application/json' }, body: fd({ ...c, name: 'テスト', privacy_consent: '1' }) })) },
  { name: '買取査定・買取LP', run: async (c) => (await import('../app/api/appraisal/route')).POST(post('/api/appraisal', { ...c, maker: 'トヨタ', model: 'アクア', year: 2018, mileageKm: 50000, name: 'テスト' })) },
  { name: '廃車', run: async (c) => (await import('../app/api/haisha/route')).POST(post('/api/haisha', { ...c, name: 'テスト', pref: '福島県' })) },
  { name: 'おまかせ出品', run: async (c) => (await import('../app/api/omakase/route')).POST(post('/api/omakase', { ...c, name: 'テスト', maker: 'トヨタ', model: 'アクア', timing: '3か月以内', agree: true })) },
  { name: 'LPチャット', run: async (c) => (await import('../app/api/lp-chat/route')).POST(post('/api/lp-chat', { ...c, name: 'テスト', message: '相談' })) },
  { name: '陸送', run: async (c) => (await import('../app/api/transport/route')).POST(post('/api/transport', { ...c, name: 'テスト' })) },
  { name: 'お問い合わせ', phone: false, run: async (c) => (await import('../app/contact/actions')).submitContact({ name: 'テスト', email: c.email, category: 'general', message: '質問' }) },
  { name: 'ローン仮審査', login: true, run: async (c) => (await import('../app/loan/actions')).submitLoanApplication({ ...c, fullName: 'テスト', vehiclePrice: 1_000_000, downPayment: 0, termMonths: 60 }) },
  { name: '買取加盟（/franchise）', login: 'account', run: async (c) => (await import('../app/franchise/actions')).submitFranchise(fd({ contact_name: 'テスト', phone: c.phone })) },
  { name: 'マイページの査定依頼', login: 'account', emailRe: /r=contact/, phoneRe: /r=contact/, run: async () => (await import('../app/dashboard/appraisal/actions')).requestAppraisal(fd({ maker: 'トヨタ', model: 'アクア', year: '2018', mileage_km: '50000', prefecture: '福島県' })) },
  { name: '加盟店登録（/dealer/register）', login: true, email: false, phoneRe: /error=phone/, run: async (c) => (await import('../app/dealer/actions')).applyDealer(fd({ name: '店', prefecture: '福島県', phone: c.phone })) },
  { name: '加盟店のスタッフ招待', phone: false, emailRe: /error=email/, run: async (c) => (await import('../app/dealer/actions')).inviteStaff(fd({ email: c.email, role: 'staff' })) },
  { name: 'ログイン用メールの登録', login: 'line', phone: false, run: async (c) => (await import('../app/dashboard/login/actions')).sendLoginEmailCode(c.email) },
  { name: '電話番号の確認', login: true, email: false, phoneRe: /電話番号の(形式|桁数)/, run: async (c) => (await import('../app/dashboard/phone/actions')).sendPhoneOtp(c.phone) },
  { name: 'ヒアリングシート', email: false, run: async (c) => (await import('../app/api/hearing/route')).POST(post('/api/hearing', { customerName: 'テスト', tel: c.phone })) },
];

const call = (p: Path, c: Contact) => {
  touched = [];
  user = p.login ? { id: 'u1', email: p.login === 'line' ? 'line_u0123456789abcdef0123456789abcdef@line.noreply.buymo.me' : p.login === 'account' ? c.email : GOOD.email, user_metadata: { phone: c.phone } } : null;
  return out(() => p.run(c));
};
beforeEach(() => { dnsCode = null; touched = []; });
const esc = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

for (const p of PATHS) {
  if (p.email !== false) test(`${p.name}：架空のメールは日本語の理由で止まり、保存も送信もしない`, async () => {
    for (const email of ['test@example.com', 'Test@Example.COM', 'a@shop.example.jp.test', 'a@example.jp', 'a@mail.example.org', 'a@mailinator.com']) {
      const r = await call(p, { ...GOOD, email });
      assert.ok('error' in r, `${email} が通った`);
      assert.match(r.error, p.emailRe ?? esc(EMAIL_ERROR), email);
    }
    dnsCode = 'ENOTFOUND'; // 実在しないドメイン
    const r = await call(p, { ...GOOD, email: 'a@no-such-domain-buymo.jp' });
    assert.ok('error' in r); assert.match(r.error, p.emailRe ?? esc(EMAIL_DOMAIN_ERROR));
  });
  if (p.phone !== false) test(`${p.name}：架空の電話は日本語の理由で止まり、保存も送信もしない`, async () => {
    for (const phone of ['09000000000', '０９０００００００００', '090-1234-5678', '0311111111']) {
      const r = await call(p, { ...GOOD, phone });
      assert.ok('error' in r, `${phone} が通った`);
      assert.match(r.error, p.phoneRe ?? esc(PHONE_ERROR), phone);
    }
  });
  test(`${p.name}：実在形式の連絡先は検証を通る（DNS の一時障害でも止めない）`, async () => {
    assert.deepEqual(await call(p, GOOD), { passed: true });
    dnsCode = 'ETIMEOUT';
    assert.deepEqual(await call(p, { ...GOOD, email: 'info@aizu-motors.co.jp' }), { passed: true });
  });
}

test('実在形式のメール・電話は今までどおり通る', () => {
  for (const e of ['a.b+c@gmail.com', 'info@buymo.me', 'x@docomo.ne.jp', 'sato@my-example.co.jp', 'x@testing.co.jp']) assert.equal(checkEmail(e), e);
  for (const p of ['090-3210-8765', '0246-32-1987', '03-6205-9417', '+81 90 3210 8765']) assert.equal(checkPhone(p), p);
});
