import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boardCase, last4, lookupStatus, siteCase, stepOf } from '../lib/case-status';

test('電話番号の下4桁・ステージの位置', () => {
  assert.equal(last4('090-1234-5678'), '5678');
  assert.equal(last4('０９０１２３４５６７８'), '5678');
  assert.equal(stepOf('査定中'), 1);
  assert.equal(stepOf('完了'), 6);
  assert.equal(stepOf('見送り'), -1);
});

test('案件ボードの案件：内部情報（電話・メモ）は返さない・査定額は提示後だけ', () => {
  const c = boardCase({ id: 'CS-7003', date: '2026/12/11', stage: '査定中', amount: 500000, genre: '車買取（買取LP・軽自動車）｜ホンダ N-BOX', car: null, ...({ tel: '090-1234-5678', memo: '社内メモ' } as object) });
  assert.deepEqual(c, { kind: 'board', id: 'CS-7003', date: '2026/12/11', stage: '査定中', step: 1, title: '車買取（買取LP・軽自動車）', amount: null });
  assert.equal(boardCase({ id: 'CS-1', stage: '査定額提示', amount: 650000 })?.amount, 650000);
});

test('サイトの査定受付：状態の対応と提示額', () => {
  const s = siteCase({ id: 'abcdef12-0000', created_at: '2026-12-11T00:00:00Z', status: 'completed', maker: 'トヨタ', model: 'プリウス', year: 2018, contact_phone: '0900000000', price_low: 600000, price_high: 700000 });
  assert.equal(s.stage, '査定額提示');
  assert.deepEqual(s.range, { low: 600000, high: 700000 });
});

test('照合：入力が足りないときは確認しない', async () => {
  assert.deepEqual(await lookupStatus('bad', '12'), { ok: false, reason: 'input' });
});

test('照合：案件ボードで下4桁が一致したら、そのメールの案件だけ返す', async () => {
  process.env.GAS_LEAD_URL = 'https://script.example/exec';
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'x';
  const orig = globalThis.fetch;
  const seen: string[] = [];
  globalThis.fetch = (async (u: string) => {
    const url = String(u); seen.push(url);
    if (url.includes('script.example')) {
      const q = new URL(url).searchParams;
      if (q.get('action') === 'authcheck') return new Response(`cb(${JSON.stringify(q.get('pw') === '5678' ? { ok: true } : { ok: false, reason: 'badpw' })})`);
      if (q.get('action') === 'mycase') return new Response(`cb(${JSON.stringify([{ id: 'CS-7003', date: '2026/12/11', stage: '査定中', tel: '09012345678', memo: 'x' }])})`);
    }
    throw new Error('offline');
  }) as typeof fetch;
  try {
    const ok = await lookupStatus('Taro@Example.com', '090-1234-5678');
    assert.equal(ok.ok, true);
    if (ok.ok) { assert.equal(ok.cases[0].id, 'CS-7003'); assert.ok(!JSON.stringify(ok.cases).includes('memo')); }
    assert.ok(seen.some((u) => u.includes('email=taro%40example.com')), 'メールは小文字にして照合');
    assert.deepEqual(await lookupStatus('taro@example.com', '0000'), { ok: false, reason: 'badpw' });
  } finally { globalThis.fetch = orig; }
});
