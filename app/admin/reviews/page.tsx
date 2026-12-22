import Link from 'next/link';
import { Star } from 'lucide-react';
import { requireAdmin } from '@/lib/admin';
import { RatingStars } from '@/components/RatingStars';
import { formatDateTime } from '@/lib/format';
import { DeleteReviewButton } from './DeleteReviewButton';

export const dynamic = 'force-dynamic';

type Row = {
  id: string; rating: number; comment: string | null; created_at: string; reviewee_id: string;
  reviewer?: { display_name: string | null } | null;
  reviewee?: { display_name: string | null } | null;
};

export default async function AdminReviewsPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const { supabase } = await requireAdmin();
  let q = supabase
    .from('reviews')
    .select('id, rating, comment, created_at, reviewee_id, reviewer:profiles!reviews_reviewer_id_fkey(display_name), reviewee:profiles!reviews_reviewee_id_fkey(display_name)')
    .order('created_at', { ascending: false })
    .limit(200);
  if (id) q = q.eq('id', id);
  const { data, error } = await q;
  const rows = (data ?? []) as unknown as Row[];

  return (
    <div className="space-y-4">
      <h1 className="flex items-center gap-2 text-2xl font-black"><Star className="h-6 w-6 text-navy-500" />評価の管理</h1>
      <p className="text-sm text-slate-500">
        取引相手への評価の一覧です（新しい順に200件まで）。{id && <Link href="/admin/reviews" className="font-bold text-navy-400 hover:underline">すべて見る</Link>}
      </p>
      {error ? (
        <p className="card p-6 text-sm text-red-600">評価を読み込めませんでした。時間をおいて開き直してください。</p>
      ) : rows.length === 0 ? (
        <p className="card p-8 text-center text-sm text-slate-500">{id ? 'この評価は見つかりません（削除済みの可能性があります）。' : '評価はまだありません。'}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="card flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="min-w-0 flex-1">
                <RatingStars value={r.rating} />
                {r.comment && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">{r.comment}</p>}
                <p className="mt-1 text-xs text-slate-400">
                  {r.reviewer?.display_name ?? '—'} → <Link href={`/users/${r.reviewee_id}`} className="font-bold text-navy-400 hover:underline">{r.reviewee?.display_name ?? '—'}</Link> ・ {formatDateTime(r.created_at)}
                </p>
              </div>
              <DeleteReviewButton id={r.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
