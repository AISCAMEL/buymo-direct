-- @verify rls_guard_version(version)
-- 会員が、自分では決められない値を書き換えられないようにする（管理者への自己昇格・本人確認済みへの書き換え・取引の状態や金額・加盟店の承認・ポイントなど）。
-- 画面からの正しい操作はサーバー側（service_role）が行うので、これまでどおり動く。
--
-- 対象：profiles / dealers / offers（守りの関数を足す）、escrow_transactions / kyc_documents / user_points / point_transactions / warranty_subscriptions（会員が直接書ける許可をやめる）。
-- 追加する列はない。既存のデータは1行も変えない。何度流しても安全。
-- 注意：取引の処理をサーバー側に移したアプリが本番に出てから流すこと。先に流すと、古いアプリの取引の画面操作が止まる。
-- 戻し方：supabase/rollbacks/20240815_rls_guards.down.sql

-- 会員本人の直接の書き込みか（サーバー側・運営は対象外）
create or replace function public.rls_guard_is_member() returns boolean
language sql stable set search_path = public, pg_temp as $$
  select current_user in ('anon', 'authenticated') and not public.is_admin()
$$;

create or replace function public.profiles_member_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if not public.rls_guard_is_member() then return new; end if;
  if tg_op = 'INSERT' then
    if new.role is distinct from 'user' or new.kyc_status is distinct from 'unverified' or new.kyc_verified_at is not null
       or new.member_tier is distinct from 'free' then
      raise exception 'この項目は変更できません' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.role is distinct from old.role or new.kyc_verified_at is distinct from old.kyc_verified_at
     or (new.kyc_status is distinct from old.kyc_status and not (new.kyc_status = 'pending' and old.kyc_status in ('unverified', 'rejected')))
     or (new.member_tier is distinct from old.member_tier and new.member_tier is distinct from 'free') then
    raise exception 'この項目は変更できません' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists profiles_member_guard on public.profiles;
create trigger profiles_member_guard before insert or update on public.profiles
  for each row execute function public.profiles_member_guard();

create or replace function public.dealers_member_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if not public.rls_guard_is_member() then return new; end if;
  if tg_op = 'INSERT' then
    if new.status is distinct from 'pending' or new.commission_rate is distinct from 3.00 or new.approved_at is not null then
      raise exception 'この項目は変更できません' using errcode = '42501';
    end if;
  elsif new.status is distinct from old.status or new.commission_rate is distinct from old.commission_rate
     or new.approved_at is distinct from old.approved_at or new.owner_id is distinct from old.owner_id
     or new.rejection_note is distinct from old.rejection_note then
    raise exception 'この項目は変更できません' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists dealers_member_guard on public.dealers;
create trigger dealers_member_guard before insert or update on public.dealers
  for each row execute function public.dealers_member_guard();

-- オファー：買主が「売主からの反対提示」や「成立」を、売主が「買主の金額」を作れないようにする
create or replace function public.offers_member_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare v_seller uuid;
begin
  if not public.rls_guard_is_member() then return new; end if;
  if tg_op = 'UPDATE' and (new.listing_id is distinct from old.listing_id or new.buyer_id is distinct from old.buyer_id
     or new.seller_id is distinct from old.seller_id) then
    raise exception 'この項目は変更できません' using errcode = '42501';
  end if;
  if auth.uid() = new.buyer_id then
    if tg_op = 'INSERT' then
      select seller_id into v_seller from public.listings where id = new.listing_id;
      if v_seller is distinct from new.seller_id then raise exception '出品者が違います' using errcode = '42501'; end if;
    end if;
    if new.status not in ('pending', 'cancelled')
       or (new.counter_amount is not null and (tg_op = 'INSERT' or new.counter_amount is distinct from old.counter_amount)) then
      raise exception 'この項目は変更できません' using errcode = '42501';
    end if;
  elsif new.amount is distinct from old.amount or new.status not in ('rejected', 'countered') then
    raise exception 'この項目は変更できません' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists offers_member_guard on public.offers;
create trigger offers_member_guard before insert or update on public.offers
  for each row execute function public.offers_member_guard();

-- 取引：作成・変更はサーバー側だけ（見ることは当事者がこれまでどおりできる）
drop policy if exists "escrow_insert_party" on public.escrow_transactions;
drop policy if exists "escrow_update_party" on public.escrow_transactions;

-- 本人確認の書類・ポイント：本人は見るだけ
drop policy if exists "Own KYC documents" on public.kyc_documents;
drop policy if exists "Own KYC documents read" on public.kyc_documents;
create policy "Own KYC documents read" on public.kyc_documents for select using (auth.uid() = user_id);
drop policy if exists "own points" on public.user_points;
drop policy if exists "own points read" on public.user_points;
create policy "own points read" on public.user_points for select using (user_id = auth.uid());
drop policy if exists "own point tx" on public.point_transactions;
drop policy if exists "own point tx read" on public.point_transactions;
create policy "own point tx read" on public.point_transactions for select using (user_id = auth.uid());

-- 故障保証：本人は見る・申し込むまで（あとからの書き換え・削除はできない）
drop policy if exists "own warranty" on public.warranty_subscriptions;
drop policy if exists "own warranty read" on public.warranty_subscriptions;
drop policy if exists "own warranty apply" on public.warranty_subscriptions;
create policy "own warranty read" on public.warranty_subscriptions for select using (user_id = auth.uid());
create policy "own warranty apply" on public.warranty_subscriptions for insert with check (user_id = auth.uid());

-- 適用済みかどうかを確かめるための印（中身は版の番号だけ）
create or replace view public.rls_guard_version as select 1 as version;
revoke all on public.rls_guard_version from anon, authenticated;
grant select on public.rls_guard_version to service_role;

notify pgrst, 'reload schema';
