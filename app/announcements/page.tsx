import { createClient } from '@/lib/supabase/server';
import { formatDate } from '@/lib/format';
import type { Announcement } from '@/lib/types';

export const revalidate = 300;
export const metadata = { title: 'お知らせ', alternates: { canonical: '/announcements' } };

const LEVEL_LABEL: Record<string, string> = { info: 'お知らせ', warning: '注意', important: '重要' };
const LEVEL_CLS: Record<string, string> = {
  info: 'bg-navy-50 text-navy-600',
  warning: 'bg-amber-100 text-amber-700',
  important: 'bg-red-100 text-red-700',
};

export default async function AnnouncementsPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from('announcements')
    .select('*')
    .eq('published', true)
    .order('created_at', { ascending: false })
    .limit(100);

  const items = (data ?? []) as Announcement[];

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-4 text-2xl font-black">お知らせ</h1>
      {items.length === 0 && <p className="card p-8 text-center text-sm text-slate-500">お知らせはありません。</p>}
      <ul className="space-y-3">
        {items.map((a) => (
          <li key={a.id} className="card p-5">
            <div className="flex items-center gap-2">
              <span className={`badge ${LEVEL_CLS[a.level]}`}>{LEVEL_LABEL[a.level]}</span>
              <span className="text-xs text-slate-400">{formatDate(a.created_at)}</span>
            </div>
            <h2 className="mt-2 font-bold">{a.title}</h2>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{a.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
