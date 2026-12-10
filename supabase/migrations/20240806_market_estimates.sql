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
