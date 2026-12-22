import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const ids = new URL(req.url).searchParams.get('ids')?.split(',').filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 12) ?? [];
  if (!ids.length) return NextResponse.json({ ids: [] }, { headers: { 'Cache-Control': 'no-store' } });
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('listings')
      .select('id')
      .in('id', ids)
      .eq('status', 'active');
    if (error) throw new Error(error.message);
    return NextResponse.json({ ids: (data ?? []).map((row: { id: string }) => row.id) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[recently-viewed] 公開中の車両確認に失敗:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: '履歴を確認できませんでした。' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
