// マイグレーションの確認・適用（lib/migrations.ts）。
//   node --import tsx scripts/migrate.ts --status   … 状態を JSON で表示（何も変えない）
//   node --import tsx scripts/migrate.ts --apply    … 未適用分を適用（SUPABASE_DB_URL が必要）
//   node --import tsx scripts/migrate.ts --deploy   … ビルドの先頭で使う。本番のビルドで SUPABASE_DB_URL があるときだけ適用。
//
// --deploy の動き
// - 本番以外（プレビュー・開発）のビルドでは何もしない（データベースは本番と共通のため、本番のデプロイだけが適用する）
// - SUPABASE_DB_URL が無ければ何もしない（ビルドは続ける）
// - 接続できないときは警告だけ出してビルドを続ける（あとで管理画面 /admin/migrations から適用できる）
// - SQL が失敗したときはビルドを止める（スキーマが揃わないまま新しいコードを公開しないため）
import { applyPendingMigrations, dbUrl, dbUrlName, getMigrationsStatus } from '../lib/migrations';

async function main() {
  const mode = process.argv[2] ?? '--status';
  if (mode === '--which') { process.stdout.write(dbUrlName() ?? ''); return; } // 使う接続先の名前だけ（値は出さない）
  if (mode === '--status') {
    console.log(JSON.stringify(await getMigrationsStatus(), null, 2));
    return;
  }
  if (mode === '--deploy') {
    const env = process.env.VERCEL_ENV;
    if (env !== 'production') { console.log(`[migrate] ${env ?? 'local'} のビルドのため、マイグレーションは適用しません`); return; }
    if (!dbUrl()) { console.log('[migrate] データベースの接続（SUPABASE_DB_URL など）が未設定のため、マイグレーションの適用をスキップします'); return; }
    console.log(`[migrate] 接続先の設定：${dbUrlName()}（値は表示しません）`);
  } else if (mode !== '--apply') {
    console.error('使い方: scripts/migrate.ts --status | --apply | --deploy'); process.exit(2);
  }
  const by = mode === '--deploy'
    ? `deploy:${process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'unknown'}`
    : `cli:${process.env.USER ?? 'local'}`;
  const r = await applyPendingMigrations({ by, log: (s) => console.log(`[migrate] ${s}`) });
  if (r.error && !r.failed) {
    const msg = `[migrate] ${r.error}`;
    if (mode === '--deploy') { console.warn(`${msg}（ビルドは続けます。/admin/migrations から適用できます）`); return; }
    console.error(msg); process.exit(1);
  }
  console.log(`[migrate] 結果：適用 ${r.applied.length} 本／確認済み ${r.verified.length} 本／baseline 記録 ${r.baselined} 本${r.failed ? `／失敗 ${r.failed.name}` : ''}`);
  if (r.failed) process.exit(1);
}

main().catch((e) => { console.error('[migrate]', e); process.exit(1); });
