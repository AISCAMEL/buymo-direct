-- BUYMO加盟店アカデミー：レッスンの修了記録（加盟店ごと）
-- ステップ1（コース0〜2）修了で案件の受付、ステップ2（コース3〜7）修了で立て替え申請ができる。
-- 読み書きはサーバー（サービスロール）経由のみ。
create table if not exists public.academy_progress (
  id           uuid primary key default gen_random_uuid(),
  dealer_id    uuid not null references public.dealers(id) on delete cascade,
  lesson_id    text not null,              -- 例 '0-1'
  user_id      uuid references public.profiles(id) on delete set null,
  completed_at timestamptz not null default now(),
  unique (dealer_id, lesson_id)
);
create index if not exists academy_progress_dealer_idx on public.academy_progress(dealer_id);
alter table public.academy_progress enable row level security;
