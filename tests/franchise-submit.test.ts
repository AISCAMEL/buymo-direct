// 加盟申込（/franchise）を実際のサーバー処理で通し、保存する金額・受付メール・FCフォームの必須を確かめる（外部には送らない）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Module from 'node:module';
import { mergePricingConfig } from '../lib/pricing-config';

const inserted: { table: string; row: Record<string, unknown> }[] = [];
const mails: string[][] = [];
const alerts: string[][] = [];
/** どんな絞り込みにも空を返す、書き込みを記録するだけの DB */
const query = (table: string): unknown => new Proxy(function () {}, {
  get: (_t, k) => {
    if (k === 'then') return (ok: (v: unknown) => void) => ok({ data: null, error: null });
    if (k === 'insert') return (row: Record<string, unknown>) => { inserted.push({ table, row }); return query(table); };
    return () => query(table);
  },
});
const db = { auth: { getUser: async () => ({ data: { user: { id: 'u1', email: 'taro.yamada@gmail.com' } } }) }, from: query };
// 本番に残っている旧い保存値（加盟金 税別55万円・新しい項目なし）を読ませる
const stored = { joiningFee: 550_000, franchiseDeposit: 100_000, squareSurchargeRate: 0.036 };
const STUBS: Record<string, unknown> = {
  'server-only': {},
  'node:dns/promises': { resolveMx: async () => [{ exchange: 'mx', priority: 1 }], resolve4: async () => ['1.1.1.1'], resolve6: async () => [] },
  'next/headers': { headers: async () => new Headers({ 'x-forwarded-for': '10.0.0.9' }), cookies: async () => ({ get: () => undefined }) },
  'next/navigation': { redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); } },
  'next/cache': { revalidatePath: () => {} },
  'next/server': { after: (f: () => unknown) => { void f(); } },
  '@/lib/supabase/server': { createClient: async () => db },
  '@/lib/supabase/service': { createServiceClient: () => db },
  '@/lib/settings': { getPricingConfig: async () => mergePricingConfig(stored) },
  '@/lib/leads/blocks': { findBlock: async () => null, BLOCK_KIND_LABEL: {} },
  '@/lib/ops-alert': { alertOps: async (_t: string, lines: string[]) => { alerts.push(lines); } },
  '@/lib/notifications': { createNotification: async () => {} },
  '@/lib/email': { sendReceiptEmail: async (_k: string, _to: string, o: { lines: string[] }) => { mails.push(o.lines); }, sendEmail: async (o: { html: string }) => { mails.push([o.html]); return { ok: true }; }, emailLayout: (_t: string, b: string) => b, opsEmail: () => null },
};
type Loader = { _load: (r: string, ...a: unknown[]) => unknown };
const orig = (Module as unknown as Loader)._load;
(Module as unknown as Loader)._load = function (r, ...a) {
  const parent = (a[0] as { filename?: string } | undefined)?.filename ?? '';
  return r in STUBS && !parent.includes('node_modules') ? STUBS[r] : orig.call(this, r, ...a);
};
const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

test('加盟申込：旧い保存値のままでも、税込110万円（カードは1,119,800円）で記録・通知する', async () => {
  const { submitFranchise } = await import('../app/franchise/actions');
  for (const [method, surcharge, total] of [['invoice', 0, 1_100_000], ['card', 19_800, 1_119_800]] as const) {
    inserted.length = mails.length = alerts.length = 0;
    await assert.rejects(submitFranchise(fd({ payment_method: method, contact_name: '山田 太郎', phone: '090-3210-8765' })), /REDIRECT \/franchise\?applied=1/);
    const app = inserted.find((x) => x.table === 'franchise_applications')!.row;
    assert.deepEqual([app.joining_fee, app.surcharge, app.total, app.status], [550_000, surcharge, total, 'pending']);
    for (const lines of [mails[0], alerts[0]]) {
      assert.ok(lines.some((l) => l.includes(`加盟時の合計（税込）：${total.toLocaleString('ja-JP')}円`)), lines.join('/'));
      assert.ok(lines.some((l) => l.includes('研修費 220,000円')));
    }
  }
});

test('FCの無料相談は会社名なし（未経験の方）でも申し込める。掲載店は会社名が必須のまま', async () => {
  const { submitLead } = await import('../app/join/actions');
  const base = { name: '山田', email: 'taro.yamada@gmail.com', area: '福島県', privacy_consent: '1' };
  inserted.length = mails.length = 0;
  assert.deepEqual(await submitLead(fd({ ...base, source: 'fc', business_type_wish: 'dealer_franchise' })), { ok: true });
  assert.ok(inserted.some((x) => x.table === 'dealer_leads'));
  assert.match(mails[0][0], /合計110万円（税込）、月額は55,000円（税別）/);
  assert.doesNotMatch(mails[0][0], /審査が通ったあと/);
  assert.equal((await submitLead(fd({ ...base, area: '', source: 'fc', business_type_wish: 'dealer_franchise' }))).ok, false);
  assert.equal((await submitLead(fd({ ...base, source: 'for-shops', business_type_wish: 'dealer_listing' }))).ok, false);
});
