-- @verify valuations(color,accident,channel) appraisal_requests(valuation_id)
-- 買取LP（kaitori.buymo.me）のかんたん査定とお申し込みをひも付けて残す
alter table public.valuations add column if not exists color    text;   -- 色（かんたん査定の選択）
alter table public.valuations add column if not exists accident text;   -- 修復歴：none / repaired / unknown
alter table public.valuations add column if not exists channel  text;   -- どこから来た査定か（kaitori_lp など。空ならサイトの査定ページ）
alter table public.appraisal_requests add column if not exists valuation_id uuid references public.valuations(id) on delete set null;
create index if not exists appraisal_requests_valuation_id_idx on public.appraisal_requests(valuation_id);
