-- @verify profiles(newsletter_token,newsletter_unsubscribed_at) newsletter_campaigns(id,subject,body_text,category,status,recipient_count,sent_count,failed_count,created_by,test_sent_at,sent_at,created_at,updated_at) newsletter_deliveries(id,campaign_id,user_id,email,status,error,sent_at,created_at)
-- メールマガジン（運営側）：購読者への一斉送信・配信停止・送信履歴。
-- 購読の希望そのものは既存の profiles.accept_newsletter（20240757）が正。
-- ここでは配信停止リンク用の合言葉（newsletter_token）と、号（キャンペーン）と宛先ごとの結果を足す。
--
-- 新しい列と表を足すだけ。既存データには触らない。何度流しても安全。
-- 会員は新しい表を直接読み書きできない（RLS 有効・許可なし）。サーバー側だけが確認のうえで読み書きする。

alter table public.profiles add column if not exists newsletter_token uuid not null default gen_random_uuid();
alter table public.profiles add column if not exists newsletter_unsubscribed_at timestamptz;
create unique index if not exists profiles_newsletter_token_idx on public.profiles (newsletter_token);
create index if not exists profiles_accept_newsletter_idx on public.profiles (accept_newsletter) where accept_newsletter;

create table if not exists public.newsletter_campaigns (
  id              uuid primary key default gen_random_uuid(),
  subject         text not null check (length(subject) between 1 and 200),
  body_text       text not null check (length(body_text) between 1 and 20000),
  category        text not null default 'weekly'
                    check (category in ('weekly','new_listings','price_drop','column','franchise','campaign','notice')),
  status          text not null default 'draft'
                    check (status in ('draft','sending','sent','partial','failed')),
  recipient_count integer not null default 0,
  sent_count      integer not null default 0,
  failed_count    integer not null default 0,
  created_by      uuid references public.profiles(id) on delete set null,
  test_sent_at    timestamptz,
  sent_at         timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists newsletter_campaigns_created_idx on public.newsletter_campaigns (created_at desc);

create table if not exists public.newsletter_deliveries (
  id          uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.newsletter_campaigns(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  email       text not null,
  status      text not null default 'pending'
                check (status in ('pending','sent','failed','skipped')),
  error       text,
  sent_at     timestamptz,
  created_at  timestamptz not null default now(),
  unique (campaign_id, user_id)
);
create index if not exists newsletter_deliveries_campaign_idx on public.newsletter_deliveries (campaign_id, status);

alter table public.newsletter_campaigns enable row level security;
alter table public.newsletter_deliveries enable row level security;
revoke all on public.newsletter_campaigns from anon, authenticated;
revoke all on public.newsletter_deliveries from anon, authenticated;
grant all on public.newsletter_campaigns to service_role;
grant all on public.newsletter_deliveries to service_role;
