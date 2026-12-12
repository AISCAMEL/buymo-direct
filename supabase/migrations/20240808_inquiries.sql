-- @verify inquiries(id,lead_no,case_id,kind,status,phone_norm,email_norm,refs,followups) inquiry_outbox(id,lead_id,kind,dedupe_key,status,attempts,next_attempt_at,last_error)
-- 申込の一元管理（入口が違っても同じお客様は1件にまとめる）と、送信の記録（自動返信・社内通知・案件ボード登録・後追い）。
-- 送信はすべて inquiry_outbox に記録し、失敗は再送・手動確認できる（黙って消えない）。dedupe_key で同じ送信は1回だけ。
create table if not exists public.inquiries (
  id              uuid primary key default gen_random_uuid(),
  lead_no         bigint generated always as identity,
  case_id         text unique,                        -- 案件ボードの案件ID（このサイトで採番：WB-<lead_no>。GAS の連番と重ならない）
  kind            text not null,                      -- kaitori / haisha / contact
  status          text not null default 'new',        -- new / contacted / in_review / quoted / won / lost / closed
  name            text,
  phone_norm      text,                               -- 数字だけ（重複判定用）
  email_norm      text,                               -- 小文字（重複判定用）
  user_id         uuid,
  summary         text,                               -- 車両など（お客様が入力した内容だけ）
  refs            jsonb not null default '[]'::jsonb, -- 受付の記録 [{table,id,source,at}]
  entries         integer not null default 1,         -- 受付回数（同じお客様の再申込で増える）
  followups       jsonb not null default '{}'::jsonb, -- 送った後追い { key: 日時 }
  status_at       timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists inquiries_phone_idx on public.inquiries (phone_norm, created_at desc);
create index if not exists inquiries_email_idx on public.inquiries (email_norm, created_at desc);
create index if not exists inquiries_status_idx on public.inquiries (status, status_at);
alter table public.inquiries enable row level security;

create table if not exists public.inquiry_outbox (
  id              uuid primary key default gen_random_uuid(),
  lead_id         uuid references public.inquiries(id) on delete cascade,
  kind            text not null,                      -- autoreply_email / autoreply_line / ops_email / slack / gas / gas_note / followup_email / digest
  dedupe_key      text not null unique,               -- 同じ送信は1回だけ
  status          text not null default 'pending',    -- pending / sent / failed / dead / skipped
  attempts        integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error      text,
  payload         jsonb not null default '{}'::jsonb,
  sent_at         timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists inquiry_outbox_due_idx on public.inquiry_outbox (status, next_attempt_at);
create index if not exists inquiry_outbox_lead_idx on public.inquiry_outbox (lead_id, created_at);
alter table public.inquiry_outbox enable row level security;
-- ポリシーは作らない（service role だけが読み書き）
