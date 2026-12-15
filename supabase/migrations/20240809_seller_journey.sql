-- @verify seller_journeys(id,appraisal_id,stage,rev,offer,terms,agreed_version,photos,buy_intent) appraisal_offers(id,appraisal_id,version,snapshot) seller_journey_events(id,journey_id,type) seller_journey_notices(dedupe_key,status)
-- 査定提示 → チャレンジ提案（ダイレクト出品）→ 出品中のケア → 売れなかったときの買取保証 → 次は買いたい。
-- 案件は appraisal_requests.id を正とし、状態は seller_journeys に1行、出来事はすべて seller_journey_events に残す。
-- 提示・出品条件はスナップショットで保存（あとで設定を変えても、提示済み・合意済みの案件の条件は変わらない）。
-- service role だけが読み書きする（お客様の操作はサーバー側で本人確認してから行う）。

-- 金額の提示の履歴（再提示しても前の提示は残る。有効なのは superseded_at が空の最新だけ）
create table if not exists public.appraisal_offers (
  id            uuid primary key default gen_random_uuid(),
  appraisal_id  uuid not null references public.appraisal_requests(id) on delete cascade,
  version       integer not null,
  snapshot      jsonb not null,                -- 3つの金額・費用・手元残額・差額・期限・条件・規約の版
  presented_by  uuid,                          -- 提示した担当者（＝保証額を承認した人）
  presented_at  timestamptz not null default now(),
  superseded_at timestamptz,
  unique (appraisal_id, version)
);
create index if not exists appraisal_offers_appraisal_idx on public.appraisal_offers (appraisal_id, version desc);
alter table public.appraisal_offers enable row level security;

create table if not exists public.seller_journeys (
  id                 uuid primary key default gen_random_uuid(),
  appraisal_id       uuid not null unique references public.appraisal_requests(id) on delete cascade,
  user_id            uuid,
  pilot              boolean not null default true,   -- 試験運用の案件（機能フラグ SELLER_JOURNEY_MODE=pilot のとき、これが true の案件だけお客様に見せる）
  stage              text not null default 'offered',
  rev                integer not null default 0,       -- 楽観ロック（二重選択・二重送信の防止）
  offer_version      integer,
  offer              jsonb,                            -- 有効な提示のスナップショット
  choice             text,                             -- challenge / buy_now / consult / decline
  choice_at          timestamptz,
  terms              jsonb,                            -- 提示中・合意済みの出品条件（version つき）
  agreed_version     integer,
  agreed_at          timestamptz,
  listing_id         uuid,
  listing_started_at timestamptz,
  photos             jsonb not null default '[]'::jsonb, -- [{url,caption,source,review,at}]
  used_tokens        jsonb not null default '[]'::jsonb, -- 使い終わったリンクの jti
  stats              jsonb not null default '{}'::jsonb, -- 出品中の進捗（閲覧・問い合わせ・価格の相談）
  next_contact_at    timestamptz,                      -- 担当者の次回連絡日
  assignee           uuid,                             -- 担当者
  consent            jsonb not null default '{}'::jsonb, -- 通知の同意・宣伝の同意・代理登録の同意（それぞれ日時）
  buy_intent         jsonb,                            -- 次は買いたい（希望条件）
  buy_search_id      uuid,                             -- 保存した検索（新着通知）
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists seller_journeys_stage_idx on public.seller_journeys (stage, next_contact_at);
create index if not exists seller_journeys_user_idx on public.seller_journeys (user_id);
alter table public.seller_journeys enable row level security;

-- 出来事（選択・合意・条件の再提示・写真・リマインダー・担当者の操作）。計測（承諾率・成約率・保証行使率）にも使う
create table if not exists public.seller_journey_events (
  id          uuid primary key default gen_random_uuid(),
  journey_id  uuid not null references public.seller_journeys(id) on delete cascade,
  type        text not null,
  actor       text not null,            -- customer / staff / system
  actor_id    uuid,
  payload     jsonb not null default '{}'::jsonb,
  at          timestamptz not null default now()
);
create index if not exists seller_journey_events_idx on public.seller_journey_events (journey_id, at);
create index if not exists seller_journey_events_type_idx on public.seller_journey_events (type, at);
alter table public.seller_journey_events enable row level security;

-- 送信の記録（同じお知らせは1回だけ：dedupe_key が一意）。失敗は audit_logs（申込の一元管理と同じ仕組み）で再送する
create table if not exists public.seller_journey_notices (
  dedupe_key  text primary key,
  journey_id  uuid references public.seller_journeys(id) on delete cascade,
  channel     text not null,            -- email / line / ops / site
  status      text not null default 'pending', -- pending / sent / failed / skipped
  last_error  text,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz
);
alter table public.seller_journey_notices enable row level security;
