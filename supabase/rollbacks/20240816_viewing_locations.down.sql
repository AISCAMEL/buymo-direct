-- ロールバック：20240816_viewing_locations.sql を戻す。
-- このフォルダ（supabase/rollbacks）は自動適用の対象外。必要なときだけ、手作業で（Supabase の SQL Editor など）実行する。
-- 先にアプリを戻してから流す。登録された場所と閲覧記録は消える。ほかの表・データには影響しない。

begin;
drop table if exists public.viewing_location_views;
drop table if exists public.viewing_locations;
do $$ begin
  if to_regclass('public.schema_migrations') is not null then
    delete from public.schema_migrations where name = '20240816_viewing_locations.sql';
  end if;
end $$;
commit;
