-- 個人の出品の「取引の方法」：direct（直接やりとり・手数料0円）／escrow（エスクロー・規定の手数料）／either（買い手と相談）
alter table public.listings add column if not exists deal_method text not null default 'either';
do $$ begin
  alter table public.listings add constraint listings_deal_method_check check (deal_method in ('direct','escrow','either'));
exception when duplicate_object then null; end $$;
