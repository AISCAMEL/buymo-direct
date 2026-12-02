-- 紹介の仕組み
-- ・referral_codes：会員ごとの紹介コード（紹介リンク /r/コード）
-- ・referrals：だれが、だれを紹介したか。成約したら本部が特典を付与する
--   特典（案）：紹介した人に5,000円分のデジタルギフト／紹介された人は買取額＋5,000円 または 名義変更代行の手数料無料
-- 読み書きはサーバー（サービスロール）経由のみ。
create table if not exists public.referral_codes (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  code       text not null unique,
  created_at timestamptz not null default now()
);
alter table public.referral_codes enable row level security;

create table if not exists public.referrals (
  id               uuid primary key default gen_random_uuid(),
  referrer_id      uuid not null references public.profiles(id) on delete cascade,
  referred_user_id uuid not null unique references public.profiles(id) on delete cascade,
  code             text not null,
  status           text not null default 'registered',  -- registered | completed | rewarded | cancelled
  deal_kind        text,                                 -- buyback（買取） | purchase（個人売買で購入） | sale（出品して売れた）
  deal_note        text,
  referred_benefit text,                                 -- bonus5000（買取額＋5,000円） | free_transfer（名義変更代行無料）
  reward_amount    integer not null default 5000,
  completed_at     timestamptz,
  rewarded_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (referrer_id <> referred_user_id)
);
create index if not exists referrals_referrer_idx on public.referrals(referrer_id, created_at desc);
alter table public.referrals enable row level security;
