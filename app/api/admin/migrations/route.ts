import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isAdminUser } from '@/lib/admin';
import { applyPendingMigrations, getMigrationsStatus } from '@/lib/migrations';

// 管理画面 /admin/migrations：状態の確認と、未適用分の適用。
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET() {
  if (!(await isAdminUser())) return NextResponse.json({ error: '権限がありません' }, { status: 403 });
  return NextResponse.json(await getMigrationsStatus());
}

export async function POST() {
  if (!(await isAdminUser())) return NextResponse.json({ error: '権限がありません' }, { status: 403 });
  let by = 'admin';
  try {
    const { data } = await (await createClient()).auth.getUser();
    if (data.user?.id) by = `admin:${data.user.id.slice(0, 8)}`;
  } catch { /* 記録用のみ */ }
  const r = await applyPendingMigrations({ by });
  return NextResponse.json({ ...r, status: await getMigrationsStatus() });
}
