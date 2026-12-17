-- 【提案・未適用】2026-12-17_ops_c_policy.sql の戻し。あのファイルで作ったテーブルだけを消す（既存テーブルには触れない）。
-- 注意：適用後に本番データが入っていれば、それも消える。実行前にバックアップを取り、承認を得ること。
drop table if exists public.ai_call_optouts;
drop table if exists public.ai_calls;
drop table if exists public.media_items;
drop table if exists public.reviews;
drop table if exists public.review_requests;
drop table if exists public.vehicle_ledger;
drop table if exists public.notification_prefs;
drop table if exists public.notifications;
drop table if exists public.dunning_events;
drop table if exists public.monthly_statements;
drop table if exists public.inquiry_ledger;
drop table if exists public.fee_consents;
drop table if exists public.fee_schedules;
drop table if exists public.partner_status_events;
drop table if exists public.partner_accounts;
