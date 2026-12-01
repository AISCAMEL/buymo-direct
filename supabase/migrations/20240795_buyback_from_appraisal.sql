-- 査定依頼から生成した買取保証リクエストを識別し、重複生成を防ぐ
alter table public.buyback_requests
  add column if not exists appraisal_id uuid references public.appraisal_requests(id) on delete set null;

create unique index if not exists buyback_requests_appraisal_id_key
  on public.buyback_requests (appraisal_id) where appraisal_id is not null;
