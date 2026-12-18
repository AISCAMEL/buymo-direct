// データベースのマイグレーション（supabase/migrations/*.sql）の適用状態の確認と、未適用分の適用。
//
// しくみ
// - 適用の記録は public.schema_migrations（ファイル名・チェックサム・状態・適用日時・適用者）に残す。
//   実行の履歴（成功・失敗・スキップ）は public.schema_migration_log に残す。どちらも service role だけが読める。
// - 適用には Postgres への接続（環境変数 SUPABASE_DB_URL）が必要。未設定なら「確認だけ」できる（service role で記録と検証を読む）。
// - 記録を始める前から手作業（SQL Editor）で適用してきた分は、MIGRATIONS_BASELINE までを「適用済み（baseline）」として記録だけする。
// - それより後のファイルは、名前の順に 1 本ずつトランザクションで適用し、成功したら記録する。失敗したらそこで止める（後続は適用しない）。
// - ファイルの先頭に `-- @verify テーブル(列,列)` を書いておくと、記録が無くても「もう入っているか」を確かめられる。
//   すべて揃っていれば、実行せずに「適用済み（verified）」として記録する（手作業で先に入れた場合の二重実行を防ぐ）。
// - `-- @no-transaction` を書いたファイルはトランザクションの外で実行する（create index concurrently など）。
// - 適用のあと PostgREST にスキーマの読み直しを指示する（新しい列・表がすぐ API から使えるように）。
//
// 入口
// - デプロイ時：scripts/migrate.ts --deploy（package.json の build の先頭。本番のビルドで SUPABASE_DB_URL があるときだけ適用）
// - 管理画面：/admin/migrations（状態の一覧と「未適用分を適用」ボタン）
// - 状態の確認（開発セッション・監視用）：GET /api/migrations/status（秘密の値は返さない）
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/** 記録を始める前に手作業で適用済みのはずの最後のファイル（これ以前は実行せず baseline として記録する） */
export const MIGRATIONS_BASELINE = '20240804_appraisal_hq_pricing.sql';

export const MIGRATIONS_DIR = path.join(process.cwd(), 'supabase/migrations');

export type VerifySpec = { table: string; columns: string[] };

export type MigrationFile = {
  name: string;
  sql: string;
  checksum: string;
  verify: VerifySpec[];
  noTransaction: boolean;
};

export type MigrationRecord = {
  name: string;
  checksum: string | null;
  status: 'applied' | 'baseline' | 'verified';
  applied_at: string;
  applied_by: string | null;
  duration_ms: number | null;
  note: string | null;
};

export type MigrationState =
  | 'applied' // この仕組みで適用した
  | 'verified' // 記録は無かったが、中身が既にあったので記録だけした
  | 'baseline' // 記録を始める前の分（手作業で適用済みとして記録）
  | 'baseline_unrecorded' // baseline 以前で、まだ記録していない（次の適用で記録だけする）
  | 'pending'; // 未適用（次の適用で実行する）

export type MigrationStatusItem = {
  name: string;
  state: MigrationState;
  /** 記録したときと中身が変わっている（適用済みのファイルを書き換えた） */
  changed?: boolean;
  /** @verify の確認結果（未適用のファイルだけ）：true=もう入っている／false=入っていない／null=確認できない */
  present?: boolean | null;
  missing?: string[];
  applied_at?: string;
  applied_by?: string | null;
};

export type MigrationsStatus = {
  ok: boolean;
  /** 適用に使う接続（SUPABASE_DB_URL）があるか */
  canApply: boolean;
  /** 記録の表（schema_migrations）があるか */
  tracking: boolean;
  /** どこから読んだか */
  source: 'postgres' | 'rest' | 'none';
  total: number;
  pending: string[];
  changed: string[];
  baseline: string;
  items: MigrationStatusItem[];
  lastApplied?: { name: string; applied_at: string; applied_by: string | null } | null;
  error?: string;
  checkedAt: string;
};

export type ApplyResult = {
  ok: boolean;
  applied: string[];
  verified: string[];
  baselined: number;
  failed?: { name: string; error: string };
  error?: string;
  status?: MigrationsStatus;
};

// ── ファイル ─────────────────────────────────────────────────────────

export function checksumOf(sql: string): string {
  return createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex');
}

/** `-- @verify table(col,col) other_table` を読む */
export function parseVerify(sql: string): VerifySpec[] {
  const out: VerifySpec[] = [];
  for (const line of sql.split('\n')) {
    const m = line.match(/^\s*--\s*@verify\s+(.+)$/);
    if (!m) continue;
    for (const part of m[1].matchAll(/([A-Za-z_][\w.]*)(?:\(([^)]*)\))?/g)) {
      const table = part[1].replace(/^public\./, '');
      const columns = (part[2] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
      if (!/^[a-z_][a-z0-9_]*$/.test(table) || columns.some((c) => !/^[a-z_][a-z0-9_]*$/.test(c))) continue;
      out.push({ table, columns });
    }
  }
  return out;
}

export function parseMigration(name: string, sql: string): MigrationFile {
  return {
    name,
    sql,
    checksum: checksumOf(sql),
    verify: parseVerify(sql),
    noTransaction: /^\s*--\s*@no-transaction\b/m.test(sql),
  };
}

export function listMigrationFiles(dir = MIGRATIONS_DIR): MigrationFile[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => /^\d+_[\w-]+\.sql$/.test(f))
    .sort()
    .map((f) => parseMigration(f, fs.readFileSync(path.join(dir, f), 'utf8')));
}

// ── 計画（純粋な関数・テスト対象） ───────────────────────────────────

export function planMigrations(
  files: MigrationFile[],
  records: MigrationRecord[],
  baseline = MIGRATIONS_BASELINE,
): MigrationStatusItem[] {
  const byName = new Map(records.map((r) => [r.name, r]));
  return files.map((f) => {
    const r = byName.get(f.name);
    if (r) {
      const changed = r.status === 'applied' && !!r.checksum && r.checksum !== f.checksum;
      return { name: f.name, state: r.status, ...(changed ? { changed } : {}), applied_at: r.applied_at, applied_by: r.applied_by };
    }
    return { name: f.name, state: f.name <= baseline ? 'baseline_unrecorded' : 'pending' };
  });
}

// ── 接続 ─────────────────────────────────────────────────────────────

/** 接続先の候補（上から順に使う）。Vercel の Supabase 連携が設定する名前にも対応する */
export const DB_URL_NAMES = ['SUPABASE_DB_URL', 'POSTGRES_URL_NON_POOLING', 'DATABASE_URL', 'POSTGRES_URL'] as const;

function projectRef(supabaseUrl: string | undefined): string | null {
  const m = /^https:\/\/([a-z0-9]{10,40})\.supabase\.co/i.exec(String(supabaseUrl ?? '').trim());
  return m ? m[1].toLowerCase() : null;
}

/**
 * 使う接続先を選ぶ（値は返すが、ログには名前だけを出すこと）。
 * - SUPABASE_DB_URL は従来どおりそのまま使う
 * - それ以外の候補は、同じ Supabase プロジェクト（NEXT_PUBLIC_SUPABASE_URL のプロジェクト）を指すときだけ使う
 * - 接続の取りまとめ（pooler の 6543 番・トランザクション方式）は、ロックが保てないためセッション方式（5432 番）に直す
 * - 接続文字列の sslmode などの指定は外す（SSL は connect() 側で設定する）
 */
export function pickDbUrl(env: Record<string, string | undefined> = process.env): { name: string; url: string } | undefined {
  const ref = projectRef(env.NEXT_PUBLIC_SUPABASE_URL);
  for (const name of DB_URL_NAMES) {
    const raw = env[name]?.trim();
    if (!raw) continue;
    if (name === 'SUPABASE_DB_URL') return { name, url: raw };
    let u: URL;
    try { u = new URL(raw); } catch { continue; }
    if (!/^postgres(ql)?:$/.test(u.protocol)) continue;
    const sameProject = !!ref && (u.hostname.toLowerCase() === `db.${ref}.supabase.co` || decodeURIComponent(u.username).toLowerCase() === `postgres.${ref}`);
    if (!sameProject) continue;
    if (/\.pooler\.supabase\.com$/i.test(u.hostname) && u.port === '6543') u.port = '5432';
    for (const k of ['sslmode', 'supa', 'pgbouncer', 'sslrootcert', 'sslcert', 'sslkey']) u.searchParams.delete(k);
    return { name, url: u.toString() };
  }
  return undefined;
}

export function dbUrl(): string | undefined {
  return pickDbUrl()?.url;
}

/** 使う接続先の名前（値は出さない） */
export function dbUrlName(): string | undefined {
  return pickDbUrl()?.name;
}

type PgClient = import('pg').Client;

async function connect(): Promise<PgClient> {
  const url = dbUrl();
  if (!url) throw new Error('データベースの接続（SUPABASE_DB_URL など）が設定されていません');
  const { Client } = await import('pg');
  // Supabase は SSL 必須。接続先の証明書は Supabase の独自CAのため、検証は省略する（通信は暗号化される）。
  const client = new Client({
    connectionString: url,
    ssl: /[?&]sslmode=disable\b/.test(url) ? false : { rejectUnauthorized: false },
    connectionTimeoutMillis: 10_000,
    statement_timeout: 120_000,
    application_name: 'buymo-migrate',
  });
  await client.connect();
  return client;
}

const BOOTSTRAP_SQL = `
create table if not exists public.schema_migrations (
  name        text primary key,
  checksum    text,
  status      text not null default 'applied',  -- applied / baseline / verified
  applied_at  timestamptz not null default now(),
  applied_by  text,
  duration_ms integer,
  note        text
);
alter table public.schema_migrations enable row level security;
create table if not exists public.schema_migration_log (
  id         bigserial primary key,
  ran_at     timestamptz not null default now(),
  ran_by     text,
  name       text,
  result     text not null,   -- applied / verified / baseline / failed / skipped
  message    text
);
alter table public.schema_migration_log enable row level security;
`;

const LOCK_KEY = 7_204_805; // 同時に2つ走らないようにするための番号（pg_advisory_lock）

// ── 検証（@verify） ──────────────────────────────────────────────────

async function verifyPg(client: PgClient, specs: VerifySpec[]): Promise<{ present: boolean; missing: string[] }> {
  const missing: string[] = [];
  for (const s of specs) {
    const t = await client.query(`select 1 from information_schema.tables where table_schema='public' and table_name=$1`, [s.table]);
    if (!t.rowCount) { missing.push(s.table); continue; }
    if (s.columns.length) {
      const c = await client.query(`select column_name from information_schema.columns where table_schema='public' and table_name=$1`, [s.table]);
      const have = new Set(c.rows.map((r: { column_name: string }) => r.column_name));
      for (const col of s.columns) if (!have.has(col)) missing.push(`${s.table}.${col}`);
    }
  }
  return { present: missing.length === 0, missing };
}

type Rest = ReturnType<typeof import('@/lib/supabase/service').createServiceClient>;

async function restClient(): Promise<Rest | null> {
  try {
    const { createServiceClient } = await import('@/lib/supabase/service');
    return createServiceClient();
  } catch {
    return null;
  }
}

/** service role で、列を取り出せるかで確かめる（接続文字列が無くても使える） */
async function verifyRest(rest: Rest, specs: VerifySpec[]): Promise<{ present: boolean | null; missing: string[] }> {
  const missing: string[] = [];
  for (const s of specs) {
    // head（本文なし）だとエラーの理由が返らないため、1行だけ取り出して確かめる
    const { error } = await rest.from(s.table).select(s.columns.length ? s.columns.join(',') : '*').limit(1);
    if (!error) continue;
    // 表・列が無いときのエラー（PostgREST / Postgres）。それ以外（権限・接続など）は「確認できない」
    if (/does not exist|Could not find|schema cache|PGRST20[045]|42P01|42703/i.test(`${error.code ?? ''} ${error.message}`)) missing.push(s.columns.length ? `${s.table}(${s.columns.join(',')})` : s.table);
    else return { present: null, missing: [] };
  }
  return { present: missing.length === 0, missing };
}

// ── 状態 ─────────────────────────────────────────────────────────────

function summarize(items: MigrationStatusItem[], extra: Omit<MigrationsStatus, 'total' | 'pending' | 'changed' | 'items' | 'baseline' | 'checkedAt' | 'lastApplied'>, records: MigrationRecord[]): MigrationsStatus {
  const applied = records.filter((r) => r.status !== 'baseline').sort((a, b) => b.applied_at.localeCompare(a.applied_at))[0];
  return {
    ...extra,
    total: items.length,
    pending: items.filter((i) => i.state === 'pending').map((i) => i.name),
    changed: items.filter((i) => i.changed).map((i) => i.name),
    baseline: MIGRATIONS_BASELINE,
    items,
    lastApplied: applied ? { name: applied.name, applied_at: applied.applied_at, applied_by: applied.applied_by } : null,
    checkedAt: new Date().toISOString(),
  };
}

/** 適用状態を調べる（読むだけ・何も変えない） */
export async function getMigrationsStatus(files = listMigrationFiles()): Promise<MigrationsStatus> {
  const canApply = !!dbUrl();
  // 1) 接続文字列があれば Postgres から直接読む
  if (canApply) {
    let client: PgClient | null = null;
    try {
      client = await connect();
      const exists = await client.query(`select to_regclass('public.schema_migrations') is not null as ok`);
      const tracking = !!exists.rows[0]?.ok;
      const records: MigrationRecord[] = tracking
        ? (await client.query(`select name, checksum, status, applied_at::text as applied_at, applied_by, duration_ms, note from public.schema_migrations`)).rows
        : [];
      const items = planMigrations(files, records);
      for (const it of items) {
        if (it.state !== 'pending') continue;
        const f = files.find((x) => x.name === it.name)!;
        if (!f.verify.length) { it.present = null; continue; }
        const v = await verifyPg(client, f.verify);
        it.present = v.present; if (v.missing.length) it.missing = v.missing;
      }
      return summarize(items, { ok: true, canApply, tracking, source: 'postgres' }, records);
    } catch (e) {
      // 接続できないときは REST で読めるだけ読む
      const fallback = await restStatus(files, canApply);
      return { ...fallback, error: `Postgres に接続できません：${e instanceof Error ? e.message : String(e)}` };
    } finally {
      await client?.end().catch(() => {});
    }
  }
  return restStatus(files, canApply);
}

async function restStatus(files: MigrationFile[], canApply: boolean): Promise<MigrationsStatus> {
  const rest = await restClient();
  if (!rest) {
    const items = planMigrations(files, []);
    return summarize(items, { ok: false, canApply, tracking: false, source: 'none', error: 'SUPABASE_SERVICE_ROLE_KEY が無いため確認できません' }, []);
  }
  const { data, error } = await rest.from('schema_migrations').select('name, checksum, status, applied_at, applied_by, duration_ms, note');
  const tracking = !error;
  const records = (tracking ? data ?? [] : []) as MigrationRecord[];
  const items = planMigrations(files, records);
  for (const it of items) {
    if (it.state !== 'pending') continue;
    const f = files.find((x) => x.name === it.name)!;
    if (!f.verify.length) { it.present = null; continue; }
    const v = await verifyRest(rest, f.verify);
    it.present = v.present; if (v.missing.length) it.missing = v.missing;
  }
  return summarize(items, { ok: true, canApply, tracking, source: 'rest' }, records);
}

// ── 適用 ─────────────────────────────────────────────────────────────

/**
 * 未適用分だけを名前の順に適用する。
 * - 記録の表が無ければ作り、baseline 以前の未記録分は「baseline」として記録だけする
 * - @verify がすべて揃っているファイルは実行せず「verified」として記録する
 * - 失敗したらそのファイルを巻き戻し、そこで止める（後続は適用しない）
 */
export async function applyPendingMigrations(opts: { by: string; files?: MigrationFile[]; log?: (s: string) => void } ): Promise<ApplyResult> {
  const files = opts.files ?? listMigrationFiles();
  const log = opts.log ?? (() => {});
  const result: ApplyResult = { ok: true, applied: [], verified: [], baselined: 0 };
  let client: PgClient;
  try {
    client = await connect();
  } catch (e) {
    return { ...result, ok: false, error: `Postgres に接続できません：${e instanceof Error ? e.message : String(e)}` };
  }
  const note = async (name: string | null, res: string, message: string | null) => {
    await client.query(`insert into public.schema_migration_log (ran_by, name, result, message) values ($1,$2,$3,$4)`, [opts.by, name, res, message]).catch(() => {});
  };
  try {
    await client.query('select pg_advisory_lock($1)', [LOCK_KEY]);
    await client.query(BOOTSTRAP_SQL);
    const records: MigrationRecord[] = (await client.query(`select name, checksum, status, applied_at::text as applied_at, applied_by, duration_ms, note from public.schema_migrations`)).rows;
    const plan = planMigrations(files, records);

    // baseline 以前の未記録分：記録だけ
    const toBaseline = plan.filter((p) => p.state === 'baseline_unrecorded');
    for (const p of toBaseline) {
      const f = files.find((x) => x.name === p.name)!;
      await client.query(
        `insert into public.schema_migrations (name, checksum, status, applied_by, note) values ($1,$2,'baseline',$3,$4) on conflict (name) do nothing`,
        [f.name, f.checksum, opts.by, '記録開始前に手作業で適用済み（baseline）'],
      );
    }
    result.baselined = toBaseline.length;
    if (toBaseline.length) { log(`baseline として記録：${toBaseline.length} 本（〜${MIGRATIONS_BASELINE}）`); await note(null, 'baseline', `${toBaseline.length} 本`); }

    for (const p of plan.filter((x) => x.state === 'pending')) {
      const f = files.find((x) => x.name === p.name)!;
      if (f.verify.length) {
        const v = await verifyPg(client, f.verify);
        if (v.present) {
          await client.query(
            `insert into public.schema_migrations (name, checksum, status, applied_by, note) values ($1,$2,'verified',$3,$4) on conflict (name) do nothing`,
            [f.name, f.checksum, opts.by, '記録は無かったが中身は既にあった（実行せず記録）'],
          );
          result.verified.push(f.name);
          log(`確認済み（実行せず記録）：${f.name}`);
          await note(f.name, 'verified', null);
          continue;
        }
      }
      const started = Date.now();
      try {
        if (!f.noTransaction) await client.query('begin');
        await client.query(f.sql);
        await client.query(
          `insert into public.schema_migrations (name, checksum, status, applied_by, duration_ms) values ($1,$2,'applied',$3,$4)
           on conflict (name) do update set checksum = excluded.checksum, status = 'applied', applied_at = now(), applied_by = excluded.applied_by, duration_ms = excluded.duration_ms`,
          [f.name, f.checksum, opts.by, Date.now() - started],
        );
        if (!f.noTransaction) await client.query('commit');
        result.applied.push(f.name);
        log(`適用：${f.name}（${Date.now() - started}ms）`);
        await note(f.name, 'applied', null);
      } catch (e) {
        if (!f.noTransaction) await client.query('rollback').catch(() => {});
        const msg = e instanceof Error ? e.message : String(e);
        result.ok = false;
        result.failed = { name: f.name, error: msg };
        log(`失敗：${f.name}：${msg}`);
        await note(f.name, 'failed', msg);
        break;
      }
    }
    if (result.applied.length) await client.query(`notify pgrst, 'reload schema'`).catch(() => {});
    if (!result.applied.length && !result.verified.length && result.ok) log('未適用のマイグレーションはありません');
  } catch (e) {
    result.ok = false;
    result.error = e instanceof Error ? e.message : String(e);
  } finally {
    await client.query('select pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => {});
    await client.end().catch(() => {});
  }
  return result;
}
