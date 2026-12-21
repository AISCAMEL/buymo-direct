-- @verify e_contracts(id,contract_no,type,status,is_test,template_version,title,fields,body,body_sha256,escrow_id,source_ref,created_by,sent_at,agreed_at,completed_at,cancelled_at,cancel_reason,created_at,updated_at)
-- @verify e_contract_parties(id,contract_id,role,name,email,user_id,token_sha256,identity_ok_at,identity_method,identity_note,identity_by,created_at)
-- @verify e_contract_consents(id,contract_id,party_id,user_id,typed_name,checks,body_sha256,template_version,identity_status,via,ip,user_agent,agreed_at)
-- @verify e_contract_events(id,contract_id,n,type,actor,detail,at,prev_sha256,sha256)
-- 自社の電子契約：契約書（本文の全文）・相手方・同意・記録。
--   送付したあとの本文、同意、記録は、DB の仕組み（トリガー）で書き換えも削除もできない。
--   全員の同意と本人確認がそろわないと「完了」にできない。
--
-- 新しい表を4つ足すだけ。既存の表・列・データには触らない。何度流しても安全。
-- この表が無いあいだ、アプリは電子契約の画面に「準備中」と出し、これまでの取引の流れのまま動く。
-- 戻し方（ロールバック）：supabase/rollbacks/20240814_e_contracts.down.sql

create table if not exists public.e_contracts (
  id               uuid primary key default gen_random_uuid(),
  contract_no      text not null unique,
  type             text not null check (type in ('kaitori', 'c2c_escrow', 'listing_shop', 'franchise')),
  status           text not null default 'draft' check (status in ('draft', 'sent', 'agreed', 'completed', 'cancelled')),
  is_test          boolean not null default false,
  template_version text not null,
  title            text not null,
  fields           jsonb not null default '{}'::jsonb,
  body             text not null,
  body_sha256      text not null check (body_sha256 ~ '^[0-9a-f]{64}$'),
  escrow_id        uuid,   -- 個人間売買の取引（escrow_transactions の id）
  source_ref       text,   -- もとの申込（例 inquiries:<id>）
  created_by       uuid,
  sent_at          timestamptz,
  agreed_at        timestamptz,
  completed_at     timestamptz,
  cancelled_at     timestamptz,
  cancel_reason    text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists e_contracts_status_idx on public.e_contracts (status, created_at desc);
create index if not exists e_contracts_source_idx on public.e_contracts (source_ref) where source_ref is not null;
-- 1つの取引に、有効な契約書は1通だけ
create unique index if not exists e_contracts_escrow_live on public.e_contracts (escrow_id) where escrow_id is not null and status <> 'cancelled';

create table if not exists public.e_contract_parties (
  id              uuid primary key default gen_random_uuid(),
  contract_id     uuid not null references public.e_contracts(id) on delete cascade,
  role            text not null check (role in ('seller', 'buyer', 'shop', 'franchisee')),
  name            text not null,
  email           text,
  user_id         uuid,
  token_sha256    text,          -- メールのリンクの鍵（ハッシュだけ）
  identity_ok_at  timestamptz,   -- 本人確認が済んだと確かめた日時
  identity_method text,
  identity_note   text,
  identity_by     uuid,
  created_at      timestamptz not null default now(),
  unique (contract_id, role)
);
create index if not exists e_contract_parties_user_idx on public.e_contract_parties (user_id) where user_id is not null;
create index if not exists e_contract_parties_email_idx on public.e_contract_parties (email) where email is not null;

create table if not exists public.e_contract_consents (
  id               uuid primary key default gen_random_uuid(),
  contract_id      uuid not null references public.e_contracts(id) on delete restrict,
  party_id         uuid not null unique references public.e_contract_parties(id) on delete restrict,
  user_id          uuid,
  typed_name       text not null,
  checks           jsonb not null,
  body_sha256      text not null,
  template_version text not null,
  identity_status  text not null,
  via              text not null check (via in ('login', 'link')),
  ip               text,
  user_agent       text,
  agreed_at        timestamptz not null
);
create index if not exists e_contract_consents_contract_idx on public.e_contract_consents (contract_id);

create table if not exists public.e_contract_events (
  id          uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.e_contracts(id) on delete cascade,
  n           integer not null check (n > 0),
  type        text not null,
  actor       text not null,
  detail      jsonb not null default '{}'::jsonb,
  at          timestamptz not null,
  prev_sha256 text,
  sha256      text not null,
  unique (contract_id, n)
);

-- 契約書：送付後は本文などを変えられない。状態は決まった順にだけ進む。
create or replace function public.e_contracts_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then raise exception '送付した契約書は削除できません'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception '契約書は下書きから始めます'; end if;
    return new;
  end if;
  if (new.id, new.contract_no, new.type, new.is_test, new.escrow_id, new.created_at) is distinct from (old.id, old.contract_no, old.type, old.is_test, old.escrow_id, old.created_at) then
    raise exception '契約書の番号・種類は変えられません';
  end if;
  if old.status <> 'draft' and (new.template_version, new.title, new.fields, new.body, new.body_sha256, new.sent_at) is distinct from (old.template_version, old.title, old.fields, old.body, old.body_sha256, old.sent_at) then
    raise exception '送付した契約書の内容は変えられません';
  end if;
  if new.status <> old.status then
    if not ((old.status = 'draft' and new.status in ('sent', 'cancelled'))
         or (old.status = 'sent' and new.status in ('agreed', 'cancelled'))
         or (old.status = 'agreed' and new.status in ('completed', 'cancelled'))
         or (old.status = 'completed' and new.status = 'cancelled')) then
      raise exception '契約書の状態をこの順番では変えられません';
    end if;
    if new.status = 'sent' and not exists (select 1 from e_contract_parties p where p.contract_id = new.id) then
      raise exception '相手方が登録されていません';
    end if;
    if new.status in ('agreed', 'completed') and exists (
      select 1 from e_contract_parties p where p.contract_id = new.id
        and not exists (select 1 from e_contract_consents c where c.party_id = p.id and c.body_sha256 = new.body_sha256)) then
      raise exception '全員の同意がそろっていません';
    end if;
    if new.status = 'completed' and exists (select 1 from e_contract_parties p where p.contract_id = new.id and p.identity_ok_at is null) then
      raise exception '本人確認が済んでいない相手がいるため、完了にできません';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- 相手方：送付後は名前・宛先を変えられない（本人確認の記録・会員とのひもづけ・リンクの再発行だけ）。
create or replace function public.e_contract_parties_guard() returns trigger language plpgsql set search_path = public as $$
declare st text; c uuid := case when tg_op = 'DELETE' then old.contract_id else new.contract_id end;
begin
  select status into st from e_contracts where id = c;
  if st is null or st = 'draft' then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op <> 'UPDATE' then raise exception '送付した契約書の相手方は変えられません'; end if;
  if (new.id, new.contract_id, new.role, new.name, new.email) is distinct from (old.id, old.contract_id, old.role, old.name, old.email)
     or (old.user_id is not null and new.user_id is distinct from old.user_id) then
    raise exception '送付した契約書の相手方は変えられません';
  end if;
  if st in ('completed', 'cancelled') and (new.identity_ok_at, new.identity_method, new.identity_note, new.identity_by) is distinct from (old.identity_ok_at, old.identity_method, old.identity_note, old.identity_by) then
    raise exception '完了・取消した契約の本人確認の記録は変えられません';
  end if;
  return new;
end $$;

-- 同意：送付済みの、同じ本文にだけ同意できる。同意と記録は書き換えも削除もできない。
create or replace function public.e_contract_consents_guard() returns trigger language plpgsql set search_path = public as $$
declare k record;
begin
  if tg_op <> 'INSERT' then raise exception '同意の記録は変えられません'; end if;
  select c.status, c.body_sha256, c.template_version into k
    from e_contracts c join e_contract_parties p on p.contract_id = c.id
   where c.id = new.contract_id and p.id = new.party_id for update of c;
  if not found or k.status <> 'sent' then raise exception 'この契約書には、いま同意できません'; end if;
  if k.body_sha256 <> new.body_sha256 or k.template_version <> new.template_version then raise exception '契約書の内容が違います'; end if;
  return new;
end $$;

create or replace function public.e_contract_events_guard() returns trigger language plpgsql set search_path = public as $$
begin
  -- 下書きの契約書を消すときだけ、一緒に消える（送付後の契約書は消せない）
  if tg_op = 'DELETE' and not exists (select 1 from e_contracts c where c.id = old.contract_id) then return old; end if;
  raise exception '契約の記録は変えられません';
end $$;

drop trigger if exists e_contracts_guard on public.e_contracts;
create trigger e_contracts_guard before insert or update or delete on public.e_contracts for each row execute function public.e_contracts_guard();
drop trigger if exists e_contract_parties_guard on public.e_contract_parties;
create trigger e_contract_parties_guard before insert or update or delete on public.e_contract_parties for each row execute function public.e_contract_parties_guard();
drop trigger if exists e_contract_consents_guard on public.e_contract_consents;
create trigger e_contract_consents_guard before insert or update or delete on public.e_contract_consents for each row execute function public.e_contract_consents_guard();
drop trigger if exists e_contract_events_guard on public.e_contract_events;
create trigger e_contract_events_guard before update or delete on public.e_contract_events for each row execute function public.e_contract_events_guard();

-- 読み書きはサーバー（service role）だけ。会員の画面はサーバーで本人を確かめてから出す。
alter table public.e_contracts enable row level security;
alter table public.e_contract_parties enable row level security;
alter table public.e_contract_consents enable row level security;
alter table public.e_contract_events enable row level security;
revoke all on public.e_contracts, public.e_contract_parties, public.e_contract_consents, public.e_contract_events from anon, authenticated;
grant select, insert, update, delete on public.e_contracts, public.e_contract_parties, public.e_contract_consents, public.e_contract_events to service_role;
revoke truncate on public.e_contracts, public.e_contract_parties, public.e_contract_consents, public.e_contract_events from service_role;
