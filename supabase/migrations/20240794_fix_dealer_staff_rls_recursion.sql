-- =============================================
-- dealer_staff RLS 無限再帰の修正
--
-- 20240009_dealers.sql の dealer_staff ポリシー
-- （"Dealer staff view" / "Dealer owner manage staff"）が
-- dealer_staff 自体を exists サブクエリで参照していたため、
-- dealer_staff へのあらゆるクエリで
--   infinite recursion detected in policy for relation "dealer_staff"
-- が発生し、見積作成（quotes のポリシーが dealer_staff を参照）と
-- スタッフ招待が失敗していた。
--
-- SECURITY DEFINER のヘルパー関数（RLS をバイパスして所属を判定）に
-- 置き換え、ポリシーから dealer_staff への直接参照をなくす。
-- =============================================

create or replace function public.dealer_ids_for_user(uid uuid)
returns setof uuid
language sql
security definer
set search_path = public
stable
as $$
  select dealer_id from public.dealer_staff where user_id = uid
$$;

create or replace function public.dealer_ids_managed_by_user(uid uuid)
returns setof uuid
language sql
security definer
set search_path = public
stable
as $$
  select dealer_id from public.dealer_staff
  where user_id = uid and role in ('owner', 'manager')
$$;

drop policy if exists "Dealer staff view" on public.dealer_staff;
create policy "Dealer staff view"
  on public.dealer_staff for select
  using (
    dealer_id in (select public.dealer_ids_for_user(auth.uid()))
    or exists (
      select 1 from public.dealers d
      where d.id = dealer_staff.dealer_id and d.owner_id = auth.uid()
    )
  );

drop policy if exists "Dealer owner manage staff" on public.dealer_staff;
create policy "Dealer owner manage staff"
  on public.dealer_staff for all
  using (
    dealer_id in (select public.dealer_ids_managed_by_user(auth.uid()))
    or exists (
      select 1 from public.dealers d
      where d.id = dealer_staff.dealer_id and d.owner_id = auth.uid()
    )
  )
  with check (
    dealer_id in (select public.dealer_ids_managed_by_user(auth.uid()))
    or exists (
      select 1 from public.dealers d
      where d.id = dealer_staff.dealer_id and d.owner_id = auth.uid()
    )
  );

-- PostgREST のスキーマキャッシュをリロード
notify pgrst, 'reload schema';
