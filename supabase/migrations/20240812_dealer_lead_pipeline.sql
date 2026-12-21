-- @verify dealer_leads(stage,stage_at,side_state,side_prev_stage,side_at,contact_tries,records,note)
-- 加盟店・プロ希望（dealer_leads）の申込に「段取り（8段階）」と各段階の記録を持たせる。
--   ①new 新規受付 → ②docs 資料送付 → ③schedule オンライン相談の日程調整 → ④meeting 面談実施
--   → ⑤review 審査・条件確認 → ⑥contract 契約 → ⑦issue 加盟店として発行 → ⑧training 研修・開始
--   段階の外：side_state = lost（見送り）| unreachable（連絡つかず）。side_prev_stage に止めた段階を残し、再開で戻す。
-- 既存の status（new|contacted|converted|closed）は残し、アプリ（lib/lead-pipeline.ts）が段階から自動で決める（互換）。
-- 記録（資料送付の日時・経路、候補日、確定日時、面談メモ、審査チェック、契約、研修、履歴）は records（jsonb）に入れる。
-- note：「加盟店として発行」が書いていたのに、どのマイグレーションにも無かった列を足す。
--
-- 何度流しても安全（if not exists・空の行だけ埋める）。自動適用が無い本番では、SQL Editor にこのファイルを貼って実行してよい。
-- 追加だけで、既存の列・値は消さない（古いコードのままでも動く：select * に列が増えるだけ）。
-- 既存行の段階は status から決める（同じ status のまま。ステップメールを再開させない）：
--   converted → training ／ contacted → docs（記録は「移行前」）／ closed → 見送り（止めた段階は new）／ new → new
--
-- 戻し方（ロールバック）：supabase/rollbacks/20240812_dealer_lead_pipeline.down.sql と docs/OPERATIONS.md「加盟店申込の段取り」を参照。
--   先にアプリを前のデプロイに戻してから実行する（古いアプリは新しい列を使わないので、列を消さなくても動く）。

alter table public.dealer_leads add column if not exists stage           text        not null default 'new';
alter table public.dealer_leads add column if not exists stage_at        timestamptz;
alter table public.dealer_leads add column if not exists side_state      text;
alter table public.dealer_leads add column if not exists side_prev_stage text;
alter table public.dealer_leads add column if not exists side_at         timestamptz;
alter table public.dealer_leads add column if not exists contact_tries   integer     not null default 0;
alter table public.dealer_leads add column if not exists records         jsonb       not null default '{}'::jsonb;
alter table public.dealer_leads add column if not exists note            text;

-- 既存行の段階（status から。stage がまだ既定値 new の行だけ）
update public.dealer_leads set stage = 'training' where status = 'converted' and stage = 'new';
update public.dealer_leads set stage = 'docs', records = records || '{"migrated": true}'::jsonb where status = 'contacted' and stage = 'new';
update public.dealer_leads set side_state = 'lost', side_prev_stage = 'new', side_at = updated_at where status = 'closed' and side_state is null;
-- 何度流しても同じ結果になるよう、stage_at は空の行だけ埋めてから既定値・必須にする（SQL Editor で手作業で流し直しても安全）
update public.dealer_leads set stage_at = coalesce(updated_at, created_at, now()) where stage_at is null;
alter table public.dealer_leads alter column stage_at set default now();
alter table public.dealer_leads alter column stage_at set not null;

alter table public.dealer_leads drop constraint if exists dealer_leads_stage_check;
alter table public.dealer_leads add constraint dealer_leads_stage_check
  check (stage in ('new', 'docs', 'schedule', 'meeting', 'review', 'contract', 'issue', 'training'));
alter table public.dealer_leads drop constraint if exists dealer_leads_side_state_check;
alter table public.dealer_leads add constraint dealer_leads_side_state_check
  check (side_state is null or side_state in ('lost', 'unreachable'));
alter table public.dealer_leads drop constraint if exists dealer_leads_side_prev_stage_check;
alter table public.dealer_leads add constraint dealer_leads_side_prev_stage_check
  check (side_prev_stage is null or side_prev_stage in ('new', 'docs', 'schedule', 'meeting', 'review', 'contract', 'issue', 'training'));

create index if not exists dealer_leads_stage_idx on public.dealer_leads(stage, stage_at);
