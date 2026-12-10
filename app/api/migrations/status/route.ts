import { NextResponse } from 'next/server';
import { getMigrationsStatus } from '@/lib/migrations';

// マイグレーションの適用状態（読むだけ）。開発セッション・監視から確認するための入口。
// 返すのはファイル名と状態だけ（接続文字列などの秘密の値は返さない）。
export const dynamic = 'force-dynamic';

export async function GET() {
  const s = await getMigrationsStatus();
  // 一覧は「未適用・変更あり」のものだけ詳しく返す（全件は件数だけ）
  const body = {
    ok: s.ok,
    canApply: s.canApply,
    tracking: s.tracking,
    source: s.source,
    total: s.total,
    baseline: s.baseline,
    pending: s.items.filter((i) => i.state === 'pending').map((i) => ({ name: i.name, present: i.present ?? null, missing: i.missing })),
    changed: s.changed,
    counts: {
      applied: s.items.filter((i) => i.state === 'applied').length,
      verified: s.items.filter((i) => i.state === 'verified').length,
      baseline: s.items.filter((i) => i.state === 'baseline').length,
      baselineUnrecorded: s.items.filter((i) => i.state === 'baseline_unrecorded').length,
    },
    recent: s.items.filter((i) => i.state === 'applied' || i.state === 'verified').slice(-10).map((i) => ({ name: i.name, state: i.state, applied_at: i.applied_at, applied_by: i.applied_by })),
    error: s.error,
    checkedAt: s.checkedAt,
  };
  return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } });
}
