-- ロールバック：20240812_dealer_lead_pipeline.sql を戻す。
-- このフォルダ（supabase/rollbacks）は自動適用の対象外。必要なときだけ、手作業で（Supabase の SQL Editor など）実行する。
--
-- 手順（docs/OPERATIONS.md「加盟店申込の段取り」も参照）
--   1. 先にアプリを戻す（Vercel で前の本番デプロイを Promote する／main で該当コミットを revert）。
--      古いアプリは新しい列を使わないので、列が残っていても動く。列を消すのは必要なときだけ。
--   2. 段階・記録を残したい場合は、消す前に書き出す：
--        create table public.dealer_leads_pipeline_backup_20240812 as
--          select id, stage, stage_at, side_state, side_prev_stage, side_at, contact_tries, records, note from public.dealer_leads;
--   3. 下の SQL を実行する。
-- status（new|contacted|converted|closed）と campaign_status は、新しい画面が段階から決めた値のまま残る（古い画面でもそのまま使える値）。

begin;
drop index if exists public.dealer_leads_stage_idx;
alter table public.dealer_leads drop constraint if exists dealer_leads_stage_check;
alter table public.dealer_leads drop constraint if exists dealer_leads_side_state_check;
alter table public.dealer_leads drop constraint if exists dealer_leads_side_prev_stage_check;
alter table public.dealer_leads
  drop column if exists stage,
  drop column if exists stage_at,
  drop column if exists side_state,
  drop column if exists side_prev_stage,
  drop column if exists side_at,
  drop column if exists contact_tries,
  drop column if exists records,
  drop column if exists note;
-- 記録を消すと、次のデプロイで再び適用される。戻したままにするなら、マイグレーションのファイルも main から外すこと。
do $$ begin
  if to_regclass('public.schema_migrations') is not null then
    delete from public.schema_migrations where name = '20240812_dealer_lead_pipeline.sql';
  end if;
end $$;
commit;
