import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OMAKASE_STEPS, omakaseView, ownsOmakase, parseListingId, publicListingUrl, sameOwner, type OmakaseApp } from '../lib/omakase';
import { claimOmakase, omakaseAppsFor } from '../lib/omakase-db';
import { omakaseCase } from '../lib/case-status';
import { STATUS_FLOW } from '../lib/ops-core/types';
import { MemoryCoreStore } from '../lib/ops-core/store';
import { applyFromArgs } from '../lib/ops-core/rpc';
import { setApplicationStatus } from '../lib/ops-core/service';

const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';
const L1 = '33333333-3333-4333-8333-333333333333';
const app = (o: Partial<OmakaseApp> = {}): OmakaseApp => ({ id: 'a1', no: 11, kind: 'omakase', status: 'new', name: '佐藤', phone: '09012345678', email: 's@example.net', vehicle: { maker: 'ホンダ', model: 'フィット', year: 2018, mileage_km: 1 }, detail: { timing: 'すぐ' }, created_at: '2026-12-29T00:00:00Z', updated_at: '2026-12-29T00:00:00Z', ...o });
const lead = (o: object = {}) => ({ id: 'l1', case_id: 'CS-7017', status: 'new', user_id: null as string | null, phone_norm: '09012345678' as string | null, email_norm: 's@example.net' as string | null, refs: [{ table: 'ops_applications', id: 'a1' }], ...o });

test('申込の持ち主：会員ID・確認済みメール・受付の会員で判定し、別人には見せない', () => {
  assert.equal(ownsOmakase(app({ detail: { user_id: U1 } }), { userId: U1 }, []), true);
  assert.equal(ownsOmakase(app({ detail: { user_id: U1 } }), { userId: U2, email: 's@example.net' }, []), false, 'ほかの会員に紐付け済み');
  assert.equal(ownsOmakase(app(), { userId: U1, email: 's@example.net' }, []), true);
  assert.equal(ownsOmakase(app(), { userId: U1 }, [lead({ user_id: U1 })]), true);
  assert.equal(ownsOmakase(app(), { userId: U1, email: 'x@example.net' }, [lead({ user_id: U1, email_norm: 'x@example.net' })]), false, '電話だけ同じ別人');
  assert.equal(ownsOmakase(app(), { userId: U1 }, []), false);
  assert.equal(sameOwner(app({ email: null }), lead()), true);
  assert.equal(sameOwner(app({ id: 'zz' }), lead()), false);
});

test('管理側のすべての状態が、お客様の表示に対応する', () => {
  for (const s of STATUS_FLOW.omakase) {
    const v = omakaseView(s.key);
    assert.ok(v.text);
    if (['withdrawn', 'rejected'].includes(s.key)) assert.equal(v.step, -1); else assert.equal(v.stage, OMAKASE_STEPS[v.step]);
  }
  assert.equal(omakaseView('listed').stage, '掲載中', '受付一覧が「完了」でも掲載中と見せる');
});

test('出品ページのリンクは、公開しているときだけ出す', () => {
  const l = { id: L1, title: 'x', seller_id: U1 };
  assert.equal(publicListingUrl({ ...l, status: 'draft' }), null);
  assert.equal(omakaseCase(app({ status: 'listed' }), 'CS-7017', { ...l, status: 'active' }).listingUrl, `/listings/${L1}`);
  assert.equal(omakaseCase(app({ status: 'preparing' }), null, { ...l, status: 'draft' }).listingUrl, undefined);
  assert.equal(parseListingId(`https://buymo.me/listings/${L1}?x=1`), L1);
  assert.equal(parseListingId('https://buymo.me/listings/'), null);
});

test('ログイン中の申込は会員が付き、状態を変えても残る。送り直しで二重にならない', async () => {
  const c = { store: new MemoryCoreStore(), now: () => new Date(), actor: 'お客様', mode: 'test' as const, reuseRecent: true, intakeHandled: true };
  const args = { kind: 'omakase', name: '佐藤', email: 's@buymo.me', maker: 'ホンダ', model: 'フィット', timing: 'すぐ' };
  const r = await applyFromArgs(c, { ...args, user_id: U1 });
  assert.ok(r.ok);
  assert.equal(r.app.detail.user_id, U1);
  const again = await applyFromArgs(c, args);
  assert.equal(again.ok && again.app.id, r.app.id);
  assert.equal((await setApplicationStatus(c, r.app.id, 'reviewing')).detail.user_id, U1);
  const guest = await applyFromArgs({ ...c, reuseRecent: false }, args);
  assert.equal(guest.ok && 'user_id' in guest.app.detail, false);
});

/** 使う問い合わせだけに答える、小さな偽DB */
function fakeDb(tables: Record<string, Record<string, unknown>[]>) {
  const val = (r: Record<string, unknown>, k: string) => { const [c, j] = k.split('->>'); return j ? (r[c] as Record<string, unknown>)?.[j] ?? null : r[c] ?? null; };
  const from = (t: string) => {
    let rows = tables[t]; let patch: object | null = null;
    const q: Record<string, unknown> = {
      select: () => q, order: () => q, limit: () => q,
      update: (p: object) => { patch = p; return q; },
      eq: (k: string, v: unknown) => { rows = rows.filter((r) => val(r, k) === v); return q; },
      is: (k: string, v: unknown) => { rows = rows.filter((r) => val(r, k) === v); return q; },
      in: (k: string, v: unknown[]) => { rows = rows.filter((r) => v.includes(val(r, k))); return q; },
      then: (ok: (x: unknown) => unknown) => { if (patch) rows.forEach((r) => Object.assign(r, patch)); return Promise.resolve({ data: structuredClone(rows), error: null }).then(ok); },
    };
    return q;
  };
  return { from } as never;
}

test('既存の申込：メールか受付の会員で見つけ、会員を記録する。本番以外では書かない', async () => {
  const mk = () => ({ ops_applications: [app(), app({ id: 'a2', email: null, phone: '08000000000' }), app({ id: 'a3', email: 'other@example.net' })] as never[], inquiries: [lead({ id: 'l2', user_id: U1, phone_norm: '08000000000', refs: [{ table: 'ops_applications', id: 'a2' }] })] as never[] });
  const ids = async (t: ReturnType<typeof mk>) => (await omakaseAppsFor({ userId: U1, email: 'S@example.net' }, fakeDb(t))).apps.map((a) => a.id).sort();
  const env = process.env.OPS_LIVE_LOCAL;
  try {
    delete process.env.OPS_LIVE_LOCAL;
    const p = mk();
    assert.deepEqual(await ids(p), ['a1', 'a2']);
    assert.equal((p.ops_applications[0] as OmakaseApp).detail.user_id, undefined);
    process.env.OPS_LIVE_LOCAL = 'on';
    const t = mk();
    assert.deepEqual(await ids(t), ['a1', 'a2']);
    assert.deepEqual(t.ops_applications.map((a: OmakaseApp) => a.detail.user_id), [U1, U1, undefined]);
    assert.deepEqual((t.ops_applications[0] as OmakaseApp).detail, { timing: 'すぐ', user_id: U1 }, 'ほかの項目は消さない');
    assert.equal(await claimOmakase([app()], U2, fakeDb(t)), 0, '先に付いた会員は変えない');
  } finally { if (env === undefined) delete process.env.OPS_LIVE_LOCAL; else process.env.OPS_LIVE_LOCAL = env; }
});

test('受付の検索：refs（jsonb）は JSON で問い合わせる。配列のままだと必ず見つからない', async () => {
  const { SupabaseStore } = await import('../lib/leads/store');
  const { leadOfApp } = await import('../lib/omakase-db');
  const { createClient } = await import('@supabase/supabase-js');
  const urls: string[] = [];
  const f = (async (u: RequestInfo | URL) => { urls.push(String(u)); return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } }); }) as typeof fetch;
  const db = createClient('https://db.invalid', 'x', { global: { fetch: f } });
  await leadOfApp('a1', db as never);
  const store = new SupabaseStore();
  (store as unknown as { db: () => unknown }).db = () => db;
  await store.findLeadByRef('ops_applications', 'a1');
  assert.equal(urls.length, 2);
  for (const u of urls) assert.equal(new URL(u).searchParams.get('refs'), 'cs.[{"table":"ops_applications","id":"a1"}]');
});
