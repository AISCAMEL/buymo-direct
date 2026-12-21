import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalJson, eventHash, newToken, normalizeBody, sha256, verifyContract, type ChainEvent } from '../lib/contracts/integrity';
import { CONTRACT_TYPES, TEMPLATES, TEST_MARK, cleanFields, fieldProblems, renderContract, type ContractType, type Fields } from '../lib/contracts/templates';
import { escrowNumbers, sameNumbers } from '../lib/contracts/escrow-fields';

const filled = (t: ContractType): Fields => cleanFields(t, Object.fromEntries(TEMPLATES[t].fields.map((d) => [d.key, d.kind === 'yen' ? '1,000,000円' : `値_${d.key}`])));

test('必須が埋まらないと送付できない。埋まれば問題なし', () => {
  for (const t of CONTRACT_TYPES) {
    assert.equal(fieldProblems(t, cleanFields(t, {})).length, TEMPLATES[t].fields.filter((d) => d.required).length);
    const f = filled(t);
    if (t === 'kaitori') f.deposit = '500000';
    assert.deepEqual(fieldProblems(t, f), []);
  }
});

test('入力した項目は、すべて契約書の全文に出る', () => {
  for (const t of CONTRACT_TYPES) {
    const f = filled(t);
    const { body } = renderContract(t, f, false);
    for (const d of TEMPLATES[t].fields) assert.ok(body.includes(d.kind === 'yen' ? '1,000,000円' : f[d.key]), `${t}.${d.key} が本文にない`);
    assert.ok(!/undefined|NaN|null/.test(body));
    const nums = [...body.matchAll(/^第(\d+)条/gm)].map((m) => Number(m[1]));
    assert.deepEqual(nums, nums.map((_, i) => i + 1), `${t} の条番号`);
  }
});

test('個別の取り決めがなくても条番号は続く', () => {
  for (const t of CONTRACT_TYPES) {
    const nums = [...renderContract(t, { ...filled(t), special: '' }, false).body.matchAll(/^第(\d+)条/gm)].map((m) => Number(m[1]));
    assert.deepEqual(nums, nums.map((_, i) => i + 1));
  }
});

test('手付金は代金の半分まで。金額は数字だけ', () => {
  const f = { ...filled('kaitori'), price: '1000001', deposit: '500000' };
  assert.deepEqual(fieldProblems('kaitori', f), []);
  assert.equal(fieldProblems('kaitori', { ...f, deposit: '500001' }).length, 1);
  assert.equal(fieldProblems('kaitori', { ...f, price: '0', deposit: '0' }).length, 1);
  assert.equal(cleanFields('kaitori', { price: '１，２３４円' }).price, '1234');
  assert.equal(fieldProblems('kaitori', { ...f, price: '百万' }).length, 1);
});

test('買取の決まりが文面と確認事項に入っている', () => {
  const { body } = renderContract('kaitori', { ...filled('kaitori'), deposit: '0' }, false);
  for (const x of ['20,000円', '全額を支払いません', '手付金の支払いはありません', '原則として取りやめることはできません']) assert.ok(body.includes(x), x);
  assert.ok(renderContract('c2c_escrow', filled('c2c_escrow'), false).body.includes('どちらか一方だけでは送金しません'));
});

test('テスト契約には印が付く', () => {
  const r = renderContract('kaitori', filled('kaitori'), true);
  assert.ok(r.title.startsWith(TEST_MARK) && r.body.startsWith(TEST_MARK));
});

test('正規化とハッシュ', () => {
  assert.equal(normalizeBody('a \r\nb\r\n\r\n'), 'a\nb\n');
  assert.equal(canonicalJson({ b: 1, a: [{ d: null, c: 'x' }], z: undefined }), '{"a":[{"c":"x","d":null}],"b":1}');
  const t = newToken();
  assert.equal(sha256(t.token), t.hash);
  assert.match(t.token, /^[\w-]{43}$/);
});

function sample() {
  const c = { id: 'c1', status: 'agreed', body: '本文\n', body_sha256: sha256('本文\n') };
  const at = '2026-12-22T01:02:03.456Z';
  const consent = { party_id: 'p1', body_sha256: c.body_sha256, typed_name: '山田 太郎', agreed_at: '2026-12-22T01:02:03.456+00:00' };
  const events: ChainEvent[] = [];
  for (const [type, detail] of [['created', {}], ['sent', { body_sha256: c.body_sha256 }], ['agreed', { party_id: 'p1', typed_name: '山田 太郎', body_sha256: c.body_sha256, agreed_at: at }]] as const) {
    const e = { contract_id: c.id, n: events.length + 1, type, actor: 'x', detail: { ...detail }, at, prev_sha256: events.at(-1)?.sha256 ?? null };
    events.push({ ...e, sha256: eventHash(e) });
  }
  return { c, consent, events };
}

test('改ざんを見つける', () => {
  const { c, consent, events } = sample();
  assert.deepEqual(verifyContract(c, [consent], events), { ok: true, problems: [] });
  const bad = (r: { ok: boolean }) => assert.equal(r.ok, false);
  bad(verifyContract({ ...c, body: '本文を書き換え\n' }, [consent], events));
  bad(verifyContract({ ...c, body: '別\n', body_sha256: sha256('別\n') }, [{ ...consent, body_sha256: sha256('別\n') }], events));
  bad(verifyContract(c, [{ ...consent, typed_name: '別人' }], events));
  bad(verifyContract(c, [{ ...consent, agreed_at: '2026-12-23T00:00:00Z' }], events));
  bad(verifyContract(c, [consent], events.slice(0, 2)));
  bad(verifyContract(c, [consent], [events[0], events[2]]));
  bad(verifyContract(c, [consent], events.map((e, i) => (i === 1 ? { ...e, actor: '別' } : e))));
  bad(verifyContract(c, [], []));
});

test('取引の金額との食い違いを見つける', () => {
  const tx = { amount: 1000000, escrow_fee: 9900, seller_fee: 9900, title_fee: 0, options_total: null };
  const n = escrowNumbers(tx);
  assert.ok(sameNumbers(cleanFields('c2c_escrow', n), n));
  assert.ok(!sameNumbers(n, escrowNumbers({ ...tx, options_total: 100 })));
});
