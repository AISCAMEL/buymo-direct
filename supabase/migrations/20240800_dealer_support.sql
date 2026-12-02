-- 加盟店サポート：本部への査定ジャッジ依頼・立て替え申請
-- ・査定ジャッジ：加盟店がユーストカーハイパーで査定 → 査定書（画像/PDF）と金額を送る → 本部がOK／金額修正／見送り
-- ・立て替え申請：買取資金を本部が立て替える（要審査）。立て替えた車は利益の50%が本部手数料
-- 読み書きはサーバー（サービスロール）経由のみ。RLSは有効化し、直接アクセスは閉じる。
create table if not exists public.dealer_support_requests (
  id               uuid primary key default gen_random_uuid(),
  req_no           bigint generated always as identity,
  dealer_id        uuid not null references public.dealers(id) on delete cascade,
  user_id          uuid references public.profiles(id) on delete set null,
  kind             text not null check (kind in ('judge', 'advance')),
  status           text not null default 'pending',  -- pending | ok | adjusted | declined | approved | rejected | withdrawn
  car_name         text not null,
  maker            text,
  model_year       integer,
  mileage          integer,
  customer_price   integer,  -- お客様の希望額
  self_price       integer,  -- 加盟店の査定額（ユーストカーハイパー）／買取予定額
  requested_amount integer,  -- 立て替え希望額
  sale_route       text,     -- auction | direct
  expected_sale    integer,  -- 売り先での見込み額
  attachment_url   text,     -- 査定書の画像・PDF
  note             text,
  hq_amount        integer,  -- 本部の判断額（修正後の査定額／承認した立て替え額）
  hq_comment       text,
  decided_by       uuid references public.profiles(id) on delete set null,
  decided_at       timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists dealer_support_requests_dealer_idx on public.dealer_support_requests(dealer_id, created_at desc);
create index if not exists dealer_support_requests_status_idx on public.dealer_support_requests(status, created_at desc);
alter table public.dealer_support_requests enable row level security;

-- オークション決算：本部が立て替えた車かどうか（手数料率が変わる）
alter table public.auction_settlements add column if not exists advanced boolean not null default false;
