import { test } from 'node:test';
import assert from 'node:assert/strict';
import { locationState, mapUrl, parseLocationInput } from '../lib/viewing-location';
import { approveViewingLocation, loadLocationSummary, revealViewingLocation, revokeViewingLocation } from '../lib/viewing-location-server';

const NOW = Date.parse('2026-12-22T00:00:00Z');
const SLOT = '2026-12-23T04:00:00Z';
const INPUT = { address: '〇〇市〇〇町1-2-3 北側駐車場', hours: '3' };

/** 表をメモリに持つ小さな偽クライアント */
function fake(o: { status?: string; blocked?: boolean; viewFails?: boolean; noTable?: boolean } = {}) {
  const t: Record<string, any[]> = {
    appointments: [{ id: 'a', conversation_id: 'c', buyer_id: 'B', seller_id: 'S', status: o.status ?? 'confirmed', confirmed_slot: SLOT }],
    viewing_locations: [], viewing_location_views: [],
  };
  let n = 0;
  const from = (name: string) => {
    const f: ((r: any) => boolean)[] = [];
    let patch: any = null;
    const rows = () => t[name].filter((r) => f.every((g) => g(r)));
    const err = o.noTable && name.startsWith('viewing') ? { message: 'no table' } : null;
    const q: any = {
      select: () => q, order: () => q, limit: () => q,
      eq: (k: string, v: unknown) => { f.push((r) => r[k] === v); return q; },
      is: (k: string, v: unknown) => { f.push((r) => (r[k] ?? null) === v); return q; },
      update: (p: any) => { patch = p; return q; },
      insert: async (r: any) => {
        if (o.viewFails && name === 'viewing_location_views') return { error: { message: 'down' } };
        t[name].push({ id: `x${n++}`, revoked_at: null, viewed_at: 'v', ...r });
        return { error: null };
      },
      maybeSingle: async () => ({ data: err ? null : rows().at(-1) ?? null, error: err }),
      then: (res: any) => { if (patch) rows().forEach((r) => Object.assign(r, patch)); return res({ data: rows(), error: err }); },
    };
    return q;
  };
  return { db: { from, rpc: async () => ({ data: !!o.blocked, error: null }) }, t };
}

test('承認の前は、買い手に場所を返さない。承認後は返し、見た記録が残る', async () => {
  const { db, t } = fake();
  assert.deepEqual(await loadLocationSummary(db, 'B', 'a', NOW), { enabled: true, summary: null });
  assert.ok((await approveViewingLocation(db, 'S', 'a', INPUT, NOW)).ok);
  const { summary } = await loadLocationSummary(db, 'B', 'a', NOW);
  assert.equal(summary?.state, 'active');
  assert.ok(!JSON.stringify(summary).includes('1-2-3'), '画面に渡す情報に住所を含めない');
  const r = await revealViewingLocation(db, 'B', summary!.id, NOW);
  assert.ok(r.ok && r.location.address.includes('1-2-3'));
  assert.equal(t.viewing_location_views.length, 1);
  assert.equal(t.viewing_location_views[0].viewer_id, 'B');
  assert.equal((await loadLocationSummary(db, 'S', 'a', NOW)).summary?.own?.views.length, 1);
});

test('承認できるのは売り手だけ。確定前・ブロック中は承認できない', async () => {
  for (const [f, uid] of [[fake(), 'B'], [fake(), 'X'], [fake({ status: 'proposed' }), 'S'], [fake({ status: 'cancelled' }), 'S'], [fake({ blocked: true }), 'S']] as const) {
    assert.ok(!(await approveViewingLocation(f.db, uid, 'a', INPUT, NOW)).ok);
    assert.equal(f.t.viewing_locations.length, 0);
  }
});

test('他人・取消し後・期限後・予定のキャンセル後・ブロック後は見られず、記録も増えない', async () => {
  const setup = async (o = {}) => { const f = fake(o); await approveViewingLocation(f.db, 'S', 'a', INPUT, NOW); return { ...f, id: f.t.viewing_locations[0].id }; };
  const a = await setup();
  for (const uid of ['X', 'S']) assert.ok(!(await revealViewingLocation(a.db, uid, a.id, NOW)).ok);
  assert.ok(!(await revealViewingLocation(a.db, 'B', a.id, Date.parse(SLOT) + 3 * 3_600_000)).ok, '期限ちょうど');
  assert.ok((await revokeViewingLocation(a.db, 'X', 'a')).ok === false);
  assert.ok((await revokeViewingLocation(a.db, 'S', 'a')).ok);
  assert.equal(a.t.viewing_locations[0].address, null, '取り消したら住所も消す');
  assert.ok(!(await revealViewingLocation(a.db, 'B', a.id, NOW)).ok);
  const c = await setup();
  c.t.appointments[0].status = 'cancelled';
  assert.ok(!(await revealViewingLocation(c.db, 'B', c.id, NOW)).ok);
  assert.equal(a.t.viewing_location_views.length + c.t.viewing_location_views.length, 0);
});

test('見た記録を残せないときは、場所を返さない。表が無いときは欄を出さない', async () => {
  const f = fake({ viewFails: true });
  await approveViewingLocation(f.db, 'S', 'a', INPUT, NOW);
  assert.ok(!(await revealViewingLocation(f.db, 'B', f.t.viewing_locations[0].id, NOW)).ok);
  assert.deepEqual(await loadLocationSummary(fake({ noTable: true }).db, 'S', 'a', NOW), { enabled: false, summary: null });
});

test('承認し直すと、前の承認は取り消される', async () => {
  const f = fake();
  await approveViewingLocation(f.db, 'S', 'a', INPUT, NOW);
  await approveViewingLocation(f.db, 'S', 'a', { ...INPUT, address: '別の待ち合わせ場所' }, NOW);
  assert.deepEqual(f.t.viewing_locations.map((r) => r.address), [null, '別の待ち合わせ場所']);
});

test('入力の確認と期限', () => {
  const ok = parseLocationInput({ ...INPUT, lat: '35.68', lng: '139.76' }, SLOT, NOW);
  assert.ok(ok.ok && ok.value.expires_at === '2026-12-23T07:00:00.000Z' && ok.value.lat === 35.68);
  for (const bad of [{ address: '' }, { address: 'あ'.repeat(201) }, { hours: '999' }, { hours: '' }, { lat: '0', lng: '0' }, { lat: '35.6' }, { lat: 'x', lng: 'y' }]) {
    assert.ok(!parseLocationInput({ ...INPUT, ...bad }, SLOT, NOW).ok, JSON.stringify(bad));
  }
  assert.ok(!parseLocationInput(INPUT, SLOT, Date.parse(SLOT) + 3 * 3_600_000).ok);
  assert.equal(locationState({ address: 'x', revoked_at: null, expires_at: 'bad' }, 'confirmed', NOW), 'expired');
  assert.ok(mapUrl({ address: '東京駅 & 1', lat: null, lng: null }).endsWith(encodeURIComponent('東京駅 & 1')));
});
