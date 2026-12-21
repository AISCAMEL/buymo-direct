// 車買取の申込 → カーメルシステムの買取査定への連携：確認キー・項目の対応（実行：npm test）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carmelToken, verifyCarmelToken, syncConfirmCode, lpMileageLabel, toCarmelLead } from '../lib/carmel-buyback';

const KEY = 'test-service-role-key';
const ID = '3f2b6c1e-8a4d-4e2f-9b1a-0c5d7e9f1a2b';

test('確認キーは受付IDごとに違い、鍵が無いと作れない・照合できる', () => {
  const t = carmelToken(ID, KEY)!;
  assert.match(t, /^[0-9a-f]{40}$/);
  assert.equal(t, carmelToken(ID.toUpperCase(), KEY));
  assert.notEqual(t, carmelToken(ID.replace('3f', '4f'), KEY));
  assert.notEqual(t, carmelToken(ID, 'other-key'));
  assert.equal(carmelToken(ID, null), null);
  assert.equal(carmelToken('not-uuid', KEY), null);
  assert.ok(verifyCarmelToken(ID, t, KEY));
  assert.ok(!verifyCarmelToken(ID, t.replace(/.$/, t.endsWith('0') ? '1' : '0'), KEY));
  assert.ok(!verifyCarmelToken(ID, 'short', KEY));
  assert.ok(!verifyCarmelToken(ID, t, null));
});

test('一括送信の確認コードは対象の組で変わる（並び順は関係ない）', () => {
  const a = syncConfirmCode('backfill', [ID, 'b'], KEY);
  assert.equal(a, syncConfirmCode('backfill', ['b', ID], KEY));
  assert.notEqual(a, syncConfirmCode('backfill', [ID], KEY));
  assert.notEqual(a, syncConfirmCode('live', [ID, 'b'], KEY));
});

test('買取LPの走行距離の代表値 → 幅の言葉', () => {
  assert.equal(lpMileageLabel(40000), '3〜5万km');
  assert.equal(lpMileageLabel(120000), '10万km以上');
  assert.equal(lpMileageLabel(41234), null);
});

test('申込の行 → カーメルへ返す形（概算査定額・走行距離の幅・状態・修復歴）', () => {
  const l = toCarmelLead({
    id: ID.toUpperCase(), created_at: '2026-12-21T11:40:00Z', source: 'kaitori_lp', status: 'pending',
    contact_name: 'テスト連携確認', contact_phone: '090-0000-0000', contact_email: null, prefecture: '(未指定)',
    maker: 'トヨタ', model: 'プリウス', year: 2018, mileage_km: 40000, color: 'ホワイト系', condition: 'good',
    repair_detail: null, diagnosis: { lp_condition: '普通', lp_repair: 'わからない' },
    ai_price_low: 800000, ai_price_high: 1000000, ai_retail_low: 1100000, ai_retail_high: 1300000,
    notes: '【買取LP・軽自動車】まとめ', photos: [{ url: 'https://x.example/1.jpg' }, { url: 'javascript:alert(1)' }],
  }, { price_est: 910000, reasoning: '価格表' });
  assert.equal(l.external_id, ID);
  assert.equal(l.prefecture, null);
  assert.equal(l.mileage_range, '3〜5万km');
  assert.equal(l.condition, '普通');
  assert.equal(l.repair, 'わからない');
  assert.deepEqual(l.estimate, { low: 800000, high: 1000000, mid: 910000, retail_low: 1100000, retail_high: 1300000, breakdown: '価格表', needs_check: false });
  assert.equal(l.page, '買取LP・軽自動車');
  assert.deepEqual(l.photos, ['https://x.example/1.jpg']);
  // 概算が出ていない（本部確認）
  const c = toCarmelLead({ id: ID, source: 'valuation', contact_name: 'A', condition: 'fair', mileage_km: 41234, notes: '【本部確認】' });
  assert.equal(c.estimate.needs_check, true);
  assert.equal(c.estimate.mid, null);
  assert.equal(c.mileage_range, null);
  assert.equal(c.condition, '傷・へこみあり');
});
