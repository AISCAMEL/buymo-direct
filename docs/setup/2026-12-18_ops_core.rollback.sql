-- 20240810_ops_core.sql の戻し。このマイグレーションで作ったものだけを消す（既存のテーブルには触れない）。
-- 注意：適用後に入ったデータ（申込・台帳・契約・口コミの記録）も消える。実行前にバックアップを取ること。
drop table if exists public.ops_reviews;
drop table if exists public.ops_contract_events;
drop table if exists public.ops_contracts;
drop table if exists public.ops_ledger;
drop table if exists public.ops_partner_events;
drop table if exists public.ops_partners;
drop table if exists public.ops_notifications;
drop table if exists public.ops_application_events;
drop table if exists public.ops_applications;
drop table if exists public.ops_settings;
drop function if exists public.ops_next_no();
drop sequence if exists public.ops_application_no;
delete from storage.buckets where id = 'ops-contracts' and not exists (select 1 from storage.objects where bucket_id = 'ops-contracts');
