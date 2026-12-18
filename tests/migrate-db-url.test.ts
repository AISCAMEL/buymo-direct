import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickDbUrl } from '../lib/migrations';

const REF = 'abcdefghijklmnopqrst';
const base = { NEXT_PUBLIC_SUPABASE_URL: `https://${REF}.supabase.co` };

test('SUPABASE_DB_URL があればそれを使う', () => {
  assert.equal(pickDbUrl({ ...base, SUPABASE_DB_URL: 'postgresql://x', POSTGRES_URL_NON_POOLING: `postgres://u:p@db.${REF}.supabase.co:5432/postgres` })?.name, 'SUPABASE_DB_URL');
});

test('連携の名前に順に落ちる（非プールを優先）・sslmode を外す', () => {
  const r = pickDbUrl({ ...base, POSTGRES_URL: `postgres://postgres.${REF}:p@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x`, POSTGRES_URL_NON_POOLING: `postgres://postgres.${REF}:p@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres?sslmode=require` });
  assert.equal(r?.name, 'POSTGRES_URL_NON_POOLING');
  assert.ok(!r?.url.includes('sslmode'));
});

test('取りまとめ（6543）はセッション方式（5432）に直す', () => {
  const r = pickDbUrl({ ...base, POSTGRES_URL: `postgres://postgres.${REF}:p@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x` });
  assert.equal(r?.name, 'POSTGRES_URL');
  assert.match(r!.url, /:5432\//);
  assert.ok(!r!.url.includes('supa='));
});

test('別のプロジェクト・別のDBを指す接続は使わない', () => {
  assert.equal(pickDbUrl({ ...base, POSTGRES_URL: 'postgres://postgres.zzzzzzzzzzzzzzzzzzzz:p@aws-0.pooler.supabase.com:6543/postgres' }), undefined);
  assert.equal(pickDbUrl({ ...base, DATABASE_URL: 'postgres://u:p@some-other-host:5432/db' }), undefined);
  assert.equal(pickDbUrl({ POSTGRES_URL: `postgres://postgres.${REF}:p@x.pooler.supabase.com:6543/postgres` }), undefined);
});
