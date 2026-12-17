-- 【提案・未適用】C 段階型の事業者区分・成果課金台帳・通知・会計・口コミ・メディア・AI電話のテーブル案。
-- 置き場所：docs/setup/proposed/（supabase/migrations ではないため、本番ビルドで自動適用されない）。
-- 適用は承認後。適用するときは supabase/migrations/ に日付つきで移し、先頭に @verify を付ける。
-- 方針：新しいテーブルを足すだけ（既存テーブルの削除・型変更・列削除はしない）。金額の列はすべて null 可（未確定）。
-- すべて RLS を有効化。事業者は自分の行だけ読める。書き込みはサーバー（service role）だけ。
-- 戻し方：docs/setup/proposed/2026-12-17_ops_c_policy.rollback.sql（このファイルで作ったものだけを消す）。

-- 事業者アカウント（無料登録店・掲載店・加盟店審査中・加盟店）
create table if not exists public.partner_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null,
  name text not null,
  tier text not null default 'registered' check (tier in ('registered','listing','franchise_review','franchise')),
  screening text not null default 'pending' check (screening in ('pending','docs_missing','approved','rejected')),
  switch_state text not null default 'none' check (switch_state in ('none','apply','disclose','review','contract','training','open')),
  fee_consent_id uuid,
  unpaid boolean not null default false,
  month_cap integer,
  listed_at timestamptz,
  opened_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.partner_status_events (
  id bigserial primary key,
  partner_id uuid not null references public.partner_accounts(id),
  event text not null,
  detail jsonb not null default '{}'::jsonb,
  actor text not null,
  at timestamptz not null default now()
);
-- 料金表（額は未確定のため null 可）と同意
create table if not exists public.fee_schedules (
  id uuid primary key default gen_random_uuid(),
  version text not null unique,
  inquiry_unit_price integer,
  joining_fee integer,
  deposit integer,
  monthly_fee integer,
  case_fee_rate numeric,
  status text not null default 'draft' check (status in ('draft','approved','retired')),
  created_at timestamptz not null default now()
);
create table if not exists public.fee_consents (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partner_accounts(id),
  fee_schedule_id uuid not null references public.fee_schedules(id),
  doc_hash text not null,
  acks jsonb not null,
  signed_at timestamptz not null default now()
);
-- 成果課金台帳
create table if not exists public.inquiry_ledger (
  id uuid primary key default gen_random_uuid(),
  inquiry_ref text not null unique,
  partner_id uuid not null references public.partner_accounts(id),
  channel text not null check (channel in ('form','reservation','chat','phone_tap')),
  contact_hash text not null,
  received_at timestamptz not null,
  month text not null,
  verdict text not null check (verdict in ('valid','duplicate','test','invalid_contact','solicitation','empty','phone_tap_pending')),
  billable boolean not null,
  over_cap boolean not null default false,
  dispute text not null default 'none' check (dispute in ('none','open','accepted','rejected')),
  dispute_reason text,
  dispute_deadline timestamptz not null,
  decided_by text,
  created_at timestamptz not null default now()
);
create index if not exists inquiry_ledger_partner_month on public.inquiry_ledger(partner_id, month);
create table if not exists public.monthly_statements (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partner_accounts(id),
  month text not null,
  billable_count integer not null default 0,
  unit_price integer,
  amount integer,
  state text not null default 'draft' check (state in ('draft','locked','issued','paid','overdue')),
  due_at timestamptz,
  unique (partner_id, month)
);
create table if not exists public.dunning_events (
  id bigserial primary key,
  statement_id uuid not null references public.monthly_statements(id),
  stage text not null check (stage in ('notify','ai_call','staff')),
  note text,
  at timestamptz not null default now()
);
-- 通知（送信予定と設定）
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  event text not null,
  channel text not null check (channel in ('mypage','line','email')),
  title text not null,
  body text not null,
  send_at timestamptz not null,
  sent_at timestamptz,
  dry_run boolean not null default true,
  dedupe_key text not null unique,
  read_at timestamptz
);
create table if not exists public.notification_prefs (
  user_id uuid primary key,
  line_linked boolean not null default false,
  email_verified boolean not null default false,
  muted text[] not null default '{}',
  quiet_from smallint not null default 21,
  quiet_to smallint not null default 9
);
-- 会計（車両ごと）
create table if not exists public.vehicle_ledger (
  id uuid primary key default gen_random_uuid(),
  owner_partner_id uuid references public.partner_accounts(id),
  name text not null,
  vin text,
  acquired_at date not null,
  purchase_price integer not null,
  purchase_paid_at date,
  channel text check (channel in ('direct','auction','retail','wholesale','shop')),
  listed_at date,
  sold_at date,
  sale_price integer,
  sale_received_at date,
  costs jsonb not null default '{}'::jsonb,
  costs_paid boolean not null default false
);
-- 口コミ
create table if not exists public.review_requests (
  id uuid primary key default gen_random_uuid(),
  transaction_ref text not null,
  user_id uuid not null,
  target text not null check (target in ('buymo','shop','franchise')),
  target_id text,
  asked_count smallint not null default 0,
  next_ask_at timestamptz,
  unique (transaction_ref, user_id)
);
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  transaction_ref text not null unique,
  user_id uuid not null,
  target text not null,
  target_id text,
  stars smallint not null check (stars between 1 and 5),
  body text not null,
  device_hash text,
  flags text[] not null default '{}',
  state text not null default 'pending' check (state in ('pending','published','hidden')),
  hidden_reason text,
  reply text,
  created_at timestamptz not null default now()
);
-- メディア
create table if not exists public.media_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('compare','article','shop','ranking','area','genre')),
  title text not null,
  body text not null,
  state text not null default 'draft' check (state in ('draft','review','scheduled','published','withdrawn')),
  sponsored boolean not null default false,
  pr_label boolean not null default false,
  sources text[] not null default '{}',
  area text,
  genre text,
  shop_class text check (shop_class in ('listing','franchise')),
  publish_at timestamptz,
  updated_at timestamptz not null default now()
);
-- AI電話
create table if not exists public.ai_calls (
  id uuid primary key default gen_random_uuid(),
  audience text not null,
  case_ref text not null,
  purpose text not null,
  scheduled_at timestamptz not null,
  called_at timestamptz,
  disclosed boolean not null default false,
  consent text not null default 'none' check (consent in ('agreed','declined','none')),
  identity text not null default 'none' check (identity in ('confirmed','unconfirmed','none')),
  outcome text check (outcome in ('completed','handoff','no_answer','callback','opt_out')),
  summary text,
  handoff_to text check (handoff_to in ('staff','hq','sv')),
  handoff_reason text,
  next_action text,
  recorded boolean not null default false
);
create table if not exists public.ai_call_optouts (
  user_id uuid primary key,
  at timestamptz not null default now()
);

-- RLS：有効化。事業者・お客様は自分の行を読むだけ。書き込みは service role（RLS を通らない）だけ。
alter table public.partner_accounts enable row level security;
alter table public.partner_status_events enable row level security;
alter table public.fee_schedules enable row level security;
alter table public.fee_consents enable row level security;
alter table public.inquiry_ledger enable row level security;
alter table public.monthly_statements enable row level security;
alter table public.dunning_events enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_prefs enable row level security;
alter table public.vehicle_ledger enable row level security;
alter table public.review_requests enable row level security;
alter table public.reviews enable row level security;
alter table public.media_items enable row level security;
alter table public.ai_calls enable row level security;
alter table public.ai_call_optouts enable row level security;

create policy "ops partner own" on public.partner_accounts for select using (owner_user_id = auth.uid());
create policy "ops ledger own" on public.inquiry_ledger for select using (partner_id in (select id from public.partner_accounts where owner_user_id = auth.uid()));
create policy "ops statement own" on public.monthly_statements for select using (partner_id in (select id from public.partner_accounts where owner_user_id = auth.uid()));
create policy "ops consent own" on public.fee_consents for select using (partner_id in (select id from public.partner_accounts where owner_user_id = auth.uid()));
create policy "ops notify own" on public.notifications for select using (user_id = auth.uid());
create policy "ops prefs own" on public.notification_prefs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "ops review req own" on public.review_requests for select using (user_id = auth.uid());
create policy "ops reviews published" on public.reviews for select using (state = 'published' or user_id = auth.uid());
create policy "ops media published" on public.media_items for select using (state = 'published');
create policy "ops optout own" on public.ai_call_optouts for all using (user_id = auth.uid()) with check (user_id = auth.uid());
