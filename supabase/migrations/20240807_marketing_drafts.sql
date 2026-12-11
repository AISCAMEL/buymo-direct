-- @verify marketing_drafts(id,channel,status,payload,source_ref,scheduled_at,published_at,result)
-- 買取集客の承認キュー：買取コラム・Instagram投稿・Googleビジネスプロフィール（投稿・写真・Q&A）・口コミ返信の下書き。
-- すべて「下書き → 承認 → 公開/投稿」。承認されたものだけが公開・送信される（lib/marketing/*）。
create table if not exists public.marketing_drafts (
  id           uuid primary key default gen_random_uuid(),
  channel      text not null,                    -- kaitori_column / instagram / gbp_post / gbp_qa / review_reply
  status       text not null default 'draft',    -- draft / approved / published / rejected / failed
  title        text,
  payload      jsonb not null default '{}'::jsonb,
  source_ref   text,                             -- 元になったもの（コラムのslug・口コミID など。二重作成の防止）
  scheduled_at timestamptz,                      -- 承認時に指定する公開・投稿の予定日時
  approved_by  text,
  approved_at  timestamptz,
  published_at timestamptz,
  result       jsonb,                            -- 投稿先の応答（投稿ID・URL・エラー）
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists marketing_drafts_channel_idx on public.marketing_drafts (channel, status, created_at desc);
create unique index if not exists marketing_drafts_source_uq on public.marketing_drafts (channel, source_ref) where source_ref is not null;
alter table public.marketing_drafts enable row level security;
-- 公開済みの買取コラムだけは誰でも読める（kaitori.buymo.me/column で表示）。書き込みは service role のみ。
drop policy if exists "kaitori columns public read" on public.marketing_drafts;
create policy "kaitori columns public read" on public.marketing_drafts
  for select using (channel = 'kaitori_column' and status = 'published');
