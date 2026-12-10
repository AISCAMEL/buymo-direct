import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listMigrationFiles, MIGRATIONS_BASELINE, parseMigration, parseVerify, planMigrations, type MigrationRecord } from '../lib/migrations';

test('@verify の読み取り', () => {
  assert.deepEqual(parseVerify('-- @verify valuations(color, accident) appraisal_requests(valuation_id)\nselect 1;'), [
    { table: 'valuations', columns: ['color', 'accident'] },
    { table: 'appraisal_requests', columns: ['valuation_id'] },
  ]);
  assert.deepEqual(parseVerify('-- @verify public.market_estimates'), [{ table: 'market_estimates', columns: [] }]);
  assert.deepEqual(parseVerify('-- @verify bad;name(drop table)'), [{ table: 'bad', columns: [] }], '不正な名前は無視');
  assert.equal(parseMigration('x.sql', '-- @no-transaction\ncreate index concurrently i on t(c);').noTransaction, true);
});

test('計画：記録済み・baseline・未適用・書き換えの判定', () => {
  const files = ['20240001_a.sql', '20240804_appraisal_hq_pricing.sql', '20240805_b.sql', '20240806_c.sql'].map((n) => parseMigration(n, `-- ${n}`));
  const rec = (name: string, status: MigrationRecord['status'], checksum: string | null): MigrationRecord => ({ name, status, checksum, applied_at: '2026-12-10T00:00:00Z', applied_by: 'test', duration_ms: null, note: null });
  // 記録なし：baseline 以前は記録だけ、それより後は未適用
  assert.deepEqual(planMigrations(files, []).map((i) => i.state), ['baseline_unrecorded', 'baseline_unrecorded', 'pending', 'pending']);
  // 記録あり：適用済み、書き換えたら changed
  const plan = planMigrations(files, [rec('20240001_a.sql', 'baseline', null), rec('20240804_appraisal_hq_pricing.sql', 'baseline', null), rec('20240805_b.sql', 'applied', 'old')]);
  assert.deepEqual(plan.map((i) => i.state), ['baseline', 'baseline', 'applied', 'pending']);
  assert.equal(plan[2].changed, true);
});

test('リポジトリのマイグレーション：名前の順・baseline がある・baseline より後のファイルには @verify がある', () => {
  const files = listMigrationFiles();
  assert.ok(files.length > 0);
  assert.ok(files.some((f) => f.name === MIGRATIONS_BASELINE), 'baseline のファイルがありません');
  const names = files.map((f) => f.name);
  assert.deepEqual([...names].sort(), names);
  assert.equal(new Set(names).size, names.length);
  for (const f of files.filter((x) => x.name > MIGRATIONS_BASELINE)) {
    assert.ok(f.verify.length > 0, `${f.name}: 先頭に「-- @verify テーブル(列,…)」を書いてください（適用済みかを確かめるため）`);
  }
});
