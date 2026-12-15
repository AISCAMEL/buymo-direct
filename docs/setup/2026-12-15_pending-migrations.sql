-- 本番DBに未適用のマイグレーション（20240805〜20240809）をまとめたもの。何度実行しても安全（if not exists / drop policy if exists）。
-- 通常は Vercel に SUPABASE_DB_URL を登録して再デプロイすれば自動で適用される。これはその代わりに Supabase の SQL Editor で実行する場合の予備。

-- ===== supabase/migrations/20240805_valuation_lp.sql =====
-- @verify valuations(color,accident,channel) appraisal_requests(valuation_id)
-- 買取LP（kaitori.buymo.me）のかんたん査定とお申し込みをひも付けて残す
alter table public.valuations add column if not exists color    text;   -- 色（かんたん査定の選択）
alter table public.valuations add column if not exists accident text;   -- 修復歴：none / repaired / unknown
alter table public.valuations add column if not exists channel  text;   -- どこから来た査定か（kaitori_lp など。空ならサイトの査定ページ）
alter table public.appraisal_requests add column if not exists valuation_id uuid references public.valuations(id) on delete set null;
create index if not exists appraisal_requests_valuation_id_idx on public.appraisal_requests(valuation_id);

-- ===== supabase/migrations/20240806_market_estimates.sql =====
-- @verify market_estimates(key,kind,input,result,created_at)
-- 概算査定のハイブリッド補正：相場情報の保存（同じ条件の車は保存期間中そのまま使う）
-- lib/valuation-ai.ts が service role で読み書きする。お客様側からは読めない。
create table if not exists public.market_estimates (
  key        text primary key,          -- 例：kaitori|トヨタ|ハリアー|2020|2|good|none
  kind       text not null,             -- kaitori / haisha
  input      jsonb,                     -- 調べた条件
  result     jsonb not null,            -- 相場の推定（販売価格の幅・中央値・確からしさ・根拠・参照URL）
  created_at timestamptz not null default now()
);
create index if not exists market_estimates_created_idx on public.market_estimates (created_at desc);
alter table public.market_estimates enable row level security;
-- ポリシーは作らない（service role だけが読み書きする）

-- ===== supabase/migrations/20240807_marketing_drafts.sql =====
-- @verify marketing_drafts(id,channel,status,payload,source_ref,scheduled_at,published_at,result)
-- 買取集客の承認キュー：買取コラム・Instagram投稿・Googleビジネスプロフィール（投稿・写真・Q&A）・口コミ返信の下書き。
-- すべて「下書き → 承認 → 公開/投稿」。承認されたものだけが公開・送信される（lib/marketing/*）。
create table if not exists public.marketing_drafts (
  id           uuid primary key default gen_random_uuid(),
  channel      text not null,                    -- kaitori_column / instagram / gbp_post / gbp_qa / review_reply
  status       text not null default 'draft',    -- draft / approved / published / rejected / failed
  title        text,
  payload      jsonb not null default '{}'::jsonb,
  source_ref   text,                             -- 元になったもの（コラムのslug・口コミID など。二重作成の防止）
  scheduled_at timestamptz,                      -- 承認時に指定する公開・投稿の予定日時
  approved_by  text,
  approved_at  timestamptz,
  published_at timestamptz,
  result       jsonb,                            -- 投稿先の応答（投稿ID・URL・エラー）
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists marketing_drafts_channel_idx on public.marketing_drafts (channel, status, created_at desc);
create unique index if not exists marketing_drafts_source_uq on public.marketing_drafts (channel, source_ref) where source_ref is not null;
alter table public.marketing_drafts enable row level security;
-- 公開済みの買取コラムだけは誰でも読める（kaitori.buymo.me/column で表示）。書き込みは service role のみ。
drop policy if exists "kaitori columns public read" on public.marketing_drafts;
create policy "kaitori columns public read" on public.marketing_drafts
  for select using (channel = 'kaitori_column' and status = 'published');

-- ===== supabase/migrations/20240808_inquiries.sql =====
-- @verify inquiries(id,lead_no,case_id,kind,status,phone_norm,email_norm,refs,followups) inquiry_outbox(id,lead_id,kind,dedupe_key,status,attempts,next_attempt_at,last_error)
-- 申込の一元管理（入口が違っても同じお客様は1件にまとめる）と、送信の記録（自動返信・社内通知・案件ボード登録・後追い）。
-- 送信はすべて inquiry_outbox に記録し、失敗は再送・手動確認できる（黙って消えない）。dedupe_key で同じ送信は1回だけ。
create table if not exists public.inquiries (
  id              uuid primary key default gen_random_uuid(),
  lead_no         bigint generated always as identity,
  case_id         text unique,                        -- 案件ボードの案件ID（このサイトで採番：WB-<lead_no>。GAS の連番と重ならない）
  kind            text not null,                      -- kaitori / haisha / contact
  status          text not null default 'new',        -- new / contacted / in_review / quoted / won / lost / closed
  name            text,
  phone_norm      text,                               -- 数字だけ（重複判定用）
  email_norm      text,                               -- 小文字（重複判定用）
  user_id         uuid,
  summary         text,                               -- 車両など（お客様が入力した内容だけ）
  refs            jsonb not null default '[]'::jsonb, -- 受付の記録 [{table,id,source,at}]
  entries         integer not null default 1,         -- 受付回数（同じお客様の再申込で増える）
  followups       jsonb not null default '{}'::jsonb, -- 送った後追い { key: 日時 }
  status_at       timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists inquiries_phone_idx on public.inquiries (phone_norm, created_at desc);
create index if not exists inquiries_email_idx on public.inquiries (email_norm, created_at desc);
create index if not exists inquiries_status_idx on public.inquiries (status, status_at);
alter table public.inquiries enable row level security;

create table if not exists public.inquiry_outbox (
  id              uuid primary key default gen_random_uuid(),
  lead_id         uuid references public.inquiries(id) on delete cascade,
  kind            text not null,                      -- autoreply_email / autoreply_line / ops_email / slack / gas / gas_note / followup_email / digest
  dedupe_key      text not null unique,               -- 同じ送信は1回だけ
  status          text not null default 'pending',    -- pending / sent / failed / dead / skipped
  attempts        integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error      text,
  payload         jsonb not null default '{}'::jsonb,
  sent_at         timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists inquiry_outbox_due_idx on public.inquiry_outbox (status, next_attempt_at);
create index if not exists inquiry_outbox_lead_idx on public.inquiry_outbox (lead_id, created_at);
alter table public.inquiry_outbox enable row level security;
-- ポリシーは作らない（service role だけが読み書き）

-- ===== supabase/migrations/20240809_seller_journey.sql =====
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
