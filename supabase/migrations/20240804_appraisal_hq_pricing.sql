-- 本部プライシング：AI査定（初回）→ 詳しい情報でAI再査定（下書き）→ 本部が見直して4つの価格を提示
alter table public.appraisal_requests add column if not exists ai_retail_low  integer;  -- 初回AIの販売相場（下限）
alter table public.appraisal_requests add column if not exists ai_retail_high integer;  -- 初回AIの販売相場（上限）
alter table public.appraisal_requests add column if not exists hq_suggested  jsonb;     -- 詳しい情報でのAI再査定（下書き）
alter table public.appraisal_requests add column if not exists hq_market     integer;   -- 本部の提示：市場の販売相場（参考）
alter table public.appraisal_requests add column if not exists hq_direct     integer;   -- 本部の提示：ダイレクト販売の推奨価格
alter table public.appraisal_requests add column if not exists hq_guarantee  integer;   -- 本部の提示：買取保証
alter table public.appraisal_requests add column if not exists hq_comment    text;      -- 本部からのコメント
alter table public.appraisal_requests add column if not exists quoted_at     timestamptz; -- 提示した日時
alter table public.appraisal_requests add column if not exists customer_choice text;        -- お客さまが選んだ売り方（buyback / direct / escrow）
alter table public.appraisal_requests add column if not exists chosen_at       timestamptz;
