-- @verify ops_applications(id,no,kind,status,partner_id,is_test) ops_application_events(id,application_id,to_status) ops_notifications(id,dedupe_key,status) ops_partners(id,kind,is_direct,screening) ops_partner_events(id,partner_id) ops_ledger(id,idempotency_key,kind,amount,month,reverses_id) ops_contracts(id,type,status,document_sha256) ops_contract_events(id,contract_id) ops_reviews(id,status,reply) ops_settings(key,value)
-- 運用の中核：申込（買取査定・おまかせ出品）・通知の送信記録・事業者の区分・問い合わせ課金台帳・契約・口コミ・設定。
-- 後方互換：新しいテーブルを足すだけ。既存のテーブル・列・データは変更しない。金額の列は null 可（単価未確定）。
-- 読み書きはサーバー（service role）だけ。ポリシーは作らない（RLS 有効・匿名と一般ユーザーは読めない）。
-- 戻し方：docs/setup/2026-12-18_ops_core.md（このファイルで作ったものだけを消す）。

create sequence if not exists public.ops_application_no;
create or replace function public.ops_next_no() returns bigint language sql security definer set search_path = public as $$ select nextval('public.ops_application_no') $$;
revoke all on function public.ops_next_no() from public, anon, authenticated;
grant execute on function public.ops_next_no() to service_role;

create table if not exists public.ops_applications (
  id uuid primary key,
  no bigint not null unique,
  kind text not null check (kind in ('kaitori','omakase')),
  status text not null,
  name text not null,
  phone text,
  email text,
  line_linked boolean not null default false,
  prefecture text,
  vehicle jsonb not null default '{}'::jsonb,
  detail jsonb not null default '{}'::jsonb,
  partner_id uuid,
  is_test boolean not null default false,
  source text not null default 'web',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ops_applications_kind_status on public.ops_applications(kind, status, created_at desc);

create table if not exists public.ops_application_events (
  id uuid primary key,
  application_id uuid not null references public.ops_applications(id) on delete cascade,
  from_status text,
  to_status text not null,
  note text,
  actor text not null,
  at timestamptz not null default now()
);
create index if not exists ops_application_events_app on public.ops_application_events(application_id, at);

create table if not exists public.ops_notifications (
  id uuid primary key,
  dedupe_key text not null unique,
  channel text not null check (channel in ('email','line','staff')),
  to_address text,
  template text not null,
  subject text not null,
  body text not null,
  ref_type text not null,
  ref_id uuid not null,
  status text not null default 'pending' check (status in ('pending','sent','test','failed','skipped')),
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists ops_notifications_status on public.ops_notifications(status, created_at);

create table if not exists public.ops_partners (
  id uuid primary key,
  name text not null,
  kind text not null check (kind in ('shop','individual')),
  is_direct boolean not null default false,
  screening text not null default 'pending' check (screening in ('pending','approved','rejected','suspended')),
  dealer_id uuid,
  prefecture text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ops_partner_events (
  id uuid primary key,
  partner_id uuid not null references public.ops_partners(id) on delete cascade,
  kind text not null,
  detail text not null,
  actor text not null,
  at timestamptz not null default now()
);

create table if not exists public.ops_ledger (
  id uuid primary key,
  idempotency_key text not null unique,
  partner_id uuid not null references public.ops_partners(id),
  application_id uuid references public.ops_applications(id),
  kind text not null check (kind in ('charge','excluded','adjustment')),
  amount integer,
  unit_price integer,
  month text not null,
  reason text not null,
  reverses_id uuid references public.ops_ledger(id),
  actor text not null,
  created_at timestamptz not null default now()
);
create index if not exists ops_ledger_month on public.ops_ledger(month, partner_id);

create table if not exists public.ops_contracts (
  id uuid primary key,
  type text not null check (type in ('kaitori_sale','omakase_listing','listing_fee_consent','franchise')),
  status text not null check (status in ('draft','sent','signed','declined','cancelled')),
  party_type text not null check (party_type in ('application','partner')),
  party_id uuid not null,
  template_version text not null,
  provider text not null,
  provider_ref text,
  document_path text,
  document_sha256 text,
  document_name text,
  sent_at timestamptz,
  signed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ops_contracts_party on public.ops_contracts(party_id);

create table if not exists public.ops_contract_events (
  id uuid primary key,
  contract_id uuid not null references public.ops_contracts(id) on delete cascade,
  from_status text,
  to_status text not null,
  note text,
  actor text not null,
  at timestamptz not null default now()
);

create table if not exists public.ops_reviews (
  id uuid primary key,
  partner_id uuid not null references public.ops_partners(id),
  application_id uuid not null unique references public.ops_applications(id),
  author_name text not null,
  rating smallint not null check (rating between 1 and 5),
  body text not null,
  status text not null default 'pending' check (status in ('pending','published','hidden','rejected')),
  flags text[] not null default '{}',
  moderation_note text,
  reply text,
  reply_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ops_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz default now()
);

alter table public.ops_applications enable row level security;
alter table public.ops_application_events enable row level security;
alter table public.ops_notifications enable row level security;
alter table public.ops_partners enable row level security;
alter table public.ops_partner_events enable row level security;
alter table public.ops_ledger enable row level security;
alter table public.ops_contracts enable row level security;
alter table public.ops_contract_events enable row level security;
alter table public.ops_reviews enable row level security;
alter table public.ops_settings enable row level security;

-- 締結済み書面の保管（非公開。サーバーだけが読み書き）
insert into storage.buckets (id, name, public) values ('ops-contracts', 'ops-contracts', false) on conflict (id) do nothing;
