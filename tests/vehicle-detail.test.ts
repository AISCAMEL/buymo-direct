import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appraisalRows, haishaRows, sourceIds, vehicleDetails } from '../lib/leads/vehicle-detail';
import { jobNote, jobNoteCls } from '../app/admin/inquiries/labels';

const at = '2026-12-21T01:00:00Z';
const val = (rows: { label: string; value: string | null }[], label: string) => { const r = rows.find((x) => x.label === label); assert.ok(r, label); return r.value; };

test('査定の申込：入力した項目はすべて出し、ない項目は null（画面で未入力）', () => {
  const r = appraisalRows({ maker: 'トヨタ', model: '(未指定)', year: 2018, mileage_km: 60000, grade: 'S', color: '白', condition: 'good', one_owner: false, has_records: true, diagnosis: { accident: 'none', lp_condition: '傷あり', lp_mileage: '5〜6万km', extra: 'x' }, notes: 'メモ' });
  assert.equal(val(r, '車種'), null);
  assert.equal(val(r, 'グレード'), 'S');
  assert.equal(val(r, '走行距離'), '60,000km');
  assert.equal(val(r, '車検満了'), null);
  assert.equal(val(r, '状態'), '傷あり', 'お客様が選んだ言葉を優先');
  assert.equal(val(r, 'ワンオーナー'), null);
  assert.equal(val(r, '記録簿'), 'あり');
  assert.equal(val(r, '事故歴（過去に事故にあったか）'), 'ない');
  assert.equal(val(r, '走行距離（選んだ範囲）'), '5〜6万km');
  assert.equal(val(r, 'extra'), 'x', '知らない項目も落とさない');
});

test('廃車の申込：コードを言葉にして出す', () => {
  const r = haishaRows({ maker: 'スズキ', year: null, run_state: 'nostart', key_state: 'nokey', shaken_months: 0, repaired: false, missing: [], offer_price: 30000 });
  assert.equal(val(r, '年式'), null);
  assert.equal(val(r, '鍵'), 'なし');
  assert.notEqual(val(r, '状態'), 'nostart');
  assert.equal(val(r, '申込時の提示額（概算）'), '30,000円');
});

test('受付ごとに並べる：新しい順・同じ査定は1回・写真は http だけ・元データがなければ受付の記録', () => {
  const refs = [
    { table: 'appraisal_requests', id: 'a1', source: '正式査定', at },
    { table: 'board', id: 'CS-7013', source: '案件ボード', at },
    { table: 'ops_applications', id: null, source: 'おまかせ出品の申込', at },
    { table: 'appraisal_buyback', id: 'a1', source: 'すぐ買取', at },
  ];
  assert.deepEqual(sourceIds(refs), { appraisal_requests: ['a1'], haisha_requests: [] });
  const jobs = [{ payload: { n: 2, i: { lines: ['お車：ホンダ フィット', '地域：—'], internalNotes: null, photos: [] } } }];
  const rows = new Map([['appraisal_requests:a1', { maker: 'トヨタ', photos: [{ url: 'https://x.test/1.jpg', caption: '前' }, { url: 'javascript:alert(1)' }] }]]);
  const d = vehicleDetails({ refs }, jobs, rows);
  assert.deepEqual(d.map((x) => x.entry), ['おまかせ出品の申込', '正式査定']);
  assert.equal(d[1].photos?.length, 1);
  assert.equal(val(d[0].rows, 'お車'), 'ホンダ フィット');
  assert.equal(val(d[0].rows, '地域'), null);
  assert.equal(val(d[0].rows, 'ご希望'), null);
  const f = vehicleDetails({ refs: refs.slice(0, 1) }, [], new Map(), new Set(['appraisal_requests']));
  assert.match(f[0].note ?? '', /読み込めませんでした/);
});

test('連絡・通知の説明：未設定は平易な案内（赤字にしない）、失敗はそのまま赤字', () => {
  assert.equal(jobNote({ kind: 'slack', last_error: 'SLACK_KAITORI_WEBHOOK_URL 未設定（案件ボードの通知で代替）' }), 'Slack通知は未設定です（案件ボードの通知で代替）');
  assert.equal(jobNote({ kind: 'slack', last_error: 'Slack 500: x' }), 'Slack 500: x');
  assert.equal(jobNote({ kind: 'slack', last_error: null }), null);
  assert.match(jobNoteCls('failed'), /red/);
  assert.doesNotMatch(jobNoteCls('skipped'), /red/);
});
