-- @verify viewing_locations(id,conversation_id,appointment_id,seller_id,buyer_id,address,lat,lng,note,expires_at,revoked_at,created_at) viewing_location_views(id,location_id,viewer_id,viewed_at)
-- 現車確認の正確な場所。売り手が承認したときだけ登録し、期限まで買い手に見せる。だれがいつ見たかも残す。
--
-- 新しい表を2つ足すだけ。既存の表・列・データには触らない。何度流しても安全。
-- 古いアプリのままでも動く（この表を使わないだけ）。
-- 会員はこの2つの表を直接読み書きできない（RLS を有効にし、許可は付けない）。サーバー側だけが確認のうえで読み書きする。
--
-- 戻し方（ロールバック）：supabase/rollbacks/20240816_viewing_locations.down.sql

create table if not exists public.viewing_locations (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references public.conversations(id) on delete cascade,
  appointment_id   uuid not null references public.appointments(id) on delete cascade,
  seller_id        uuid not null references public.profiles(id) on delete cascade,
  buyer_id         uuid not null references public.profiles(id) on delete cascade,
  address          text check (address is null or length(address) between 1 and 200), -- 取消し後は null（住所を残さない）
  lat              double precision check (lat between -90 and 90),
  lng              double precision check (lng between -180 and 180),
  note             text check (note is null or length(note) <= 200),
  expires_at       timestamptz not null,   -- この時刻を過ぎたら買い手に見せない
  revoked_at       timestamptz,            -- 売り手が取り消した時刻
  created_at       timestamptz not null default now()
);
-- 1つの予定に、有効な承認は1つだけ
create unique index if not exists viewing_locations_active_idx on public.viewing_locations (appointment_id) where revoked_at is null;
create index if not exists viewing_locations_appt_idx on public.viewing_locations (appointment_id, created_at desc);

create table if not exists public.viewing_location_views (
  id           uuid primary key default gen_random_uuid(),
  location_id  uuid not null references public.viewing_locations(id) on delete cascade,
  viewer_id    uuid not null references public.profiles(id) on delete cascade,
  viewed_at    timestamptz not null default now()
);
create index if not exists viewing_location_views_idx on public.viewing_location_views (location_id, viewed_at desc);

alter table public.viewing_locations enable row level security;
alter table public.viewing_location_views enable row level security;
revoke all on public.viewing_locations from anon, authenticated;
revoke all on public.viewing_location_views from anon, authenticated;
grant all on public.viewing_locations to service_role;
grant all on public.viewing_location_views to service_role;
