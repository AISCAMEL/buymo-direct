-- ロールバック：20240813_inquiry_blocks.sql を戻す。
-- このフォルダ（supabase/rollbacks）は自動適用の対象外。必要なときだけ、手作業で（Supabase の SQL Editor など）実行する。
--
-- 手順
--   1. 先にアプリを戻す（Vercel で前の本番デプロイを Promote する／main で該当コミットを revert）。
--      古いアプリはこの表を使わないので、表が残っていても動く。表を消すのは必要なときだけ。
--   2. 登録したブロックを残したい場合は、消す前に書き出す：
--        create table public.inquiry_blocks_backup_20240813 as select * from public.inquiry_blocks;
--   3. 下の SQL を実行する。
-- 申込（inquiries）は消えない。ブロックで受け付けた申込は「見送り」のまま残り、followups.blocked の印も残る
-- （古いアプリは印を読まないので、ふつうの見送りの申込として表示される）。

begin;
drop table if exists public.inquiry_blocks;
do $$ begin
  if to_regclass('public.schema_migrations') is not null then
    delete from public.schema_migrations where name = '20240813_inquiry_blocks.sql';
  end if;
end $$;
commit;
