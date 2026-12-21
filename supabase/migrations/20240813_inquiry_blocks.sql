-- @verify inquiry_blocks(id,kind,value,reason,source_lead_id,source_case_id,created_by,created_at,released_at,released_by)
-- 申込のブロック（業者の営業など）。管理画面「申込の一元管理」から登録・解除する。
--   kind：email（メールアドレス）／domain（メールのドメイン）／phone（電話番号）。value は正規化した値。
--   ブロック済みの相手からの申込は inquiries に「見送り」として記録し（followups.blocked に印）、
--   自動返信・社内メール・Slack・LINE・案件ボード登録を送らない（lib/leads/pipeline.ts）。
--   解除は released_at を入れるだけ（行は消さない＝いつ誰が登録・解除したかが残る）。
--
-- 新しい表を足すだけ。既存の表・列・データには触らない（inquiries も変えない。印は既存の followups 列に入れる）。
-- 何度流しても安全（if not exists）。古いアプリのままでも動く（この表を使わないだけ）。
-- この表が無いあいだ・読めないときは、アプリはブロックせずにふだんどおり受け付ける。
--
-- 戻し方（ロールバック）：supabase/rollbacks/20240813_inquiry_blocks.down.sql

create table if not exists public.inquiry_blocks (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('email', 'domain', 'phone')),
  value           text not null check (length(value) between 3 and 254),
  reason          text,
  source_lead_id  uuid references public.inquiries(id) on delete set null, -- 登録のもとになった申込
  source_case_id  text,                                                    -- その受付番号（表示用）
  created_by      uuid,                                                    -- 登録した管理者（auth.users の id）
  created_at      timestamptz not null default now(),
  released_at     timestamptz,                                             -- 解除した日時（null＝有効）
  released_by     uuid
);
-- 同じ対象の有効なブロックは1件だけ
create unique index if not exists inquiry_blocks_active_uniq on public.inquiry_blocks (kind, value) where released_at is null;
create index if not exists inquiry_blocks_created_idx on public.inquiry_blocks (created_at desc);
alter table public.inquiry_blocks enable row level security;
-- ポリシーは作らない（service role だけが読み書き）
