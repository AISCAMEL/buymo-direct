// 申込テーブル（inquiries）などが本番DBに無いときの「1回だけの設定」を用意する。
// サイトが持っている接続（service role）では表を作れない（データの読み書き専用で、表の作成はできない）。
// そこで、運営者が Supabase の SQL 入力画面に貼り付けて実行するだけで済むよう、必要な SQL をまとめて渡す。
// どの SQL も「無ければ作る」形で、何度実行しても同じ結果になる（既存のデータは消さない・変えない）。
import { getMigrationsStatus, listMigrationFiles, type MigrationFile } from '@/lib/migrations';

export const INQUIRIES_MIGRATION = '20240808_inquiries.sql';

/** Supabase の URL（https://<ref>.supabase.co）から、SQL 入力画面の URL を作る */
export function sqlEditorUrl(supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL): string | null {
  const m = String(supabaseUrl ?? '').match(/^https:\/\/([a-z0-9]{10,40})\.supabase\.co\/?$/);
  return m ? `https://supabase.com/dashboard/project/${m[1]}/sql/new` : null;
}

/** 貼り付け用の SQL：未反映のファイルを名前の順につなぐ（無ければ inquiries の分だけ） */
export function buildSetupSql(files: MigrationFile[], names: string[]): string {
  const pick = files.filter((f) => names.includes(f.name));
  const list = pick.length ? pick : files.filter((f) => f.name === INQUIRIES_MIGRATION);
  return [
    '-- BUYMO：申込の一元管理などに必要な表を作ります（無ければ作る・何度実行しても同じ・既存のデータは消しません）',
    ...list.map((f) => `\n-- ===== ${f.name} =====\n${f.sql.trim()}\n`),
  ].join('\n');
}

export async function manualSetup(): Promise<{ sql: string; files: string[]; editorUrl: string | null }> {
  const files = listMigrationFiles();
  let names: string[] = [];
  try {
    const s = await getMigrationsStatus(files);
    names = s.items.filter((i) => i.state === 'pending' && i.present !== true).map((i) => i.name);
  } catch { /* 確認できなければ inquiries の分だけ */ }
  if (!names.length) names = [INQUIRIES_MIGRATION];
  return { sql: buildSetupSql(files, names), files: names, editorUrl: sqlEditorUrl() };
}
