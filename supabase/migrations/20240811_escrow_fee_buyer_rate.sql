-- @verify escrow_fee_rules(id,effective_from,rate,cap,payer,rounding,tax,note)
-- エスクロー手数料を「価格帯ごとの定額・売主買主の折半」から「買い手のみ負担・売買代金の1％・上限30,000円」に変更する（2026-12-18 決定）。
-- 計算はアプリ側（lib/escrow-fee.ts）。このファイルでは：
--   1) 規定の変更履歴の表 escrow_fee_rules を作り、新方式の規定を1行記録する（いつから何の規定か）。
--   2) 保存済みの料金設定（app_settings.key='pricing'）から旧方式の価格帯（escrowTiers）を外し、新方式の初期値を入れる。
--      既に新方式の値（escrowFeeRate / escrowFeeCap）が保存されていれば上書きしない（管理画面での変更を尊重）。
-- 変更しないもの：
--   - 取引ごとの手数料（escrow_transactions.escrow_fee / seller_fee）。作成時の記録であり、過去の取引は遡って変えない。
--   - 掲載店・加盟店の問い合わせ課金（ops-core）の設定・台帳。
-- 読み書きはサーバー（service role）だけ。ポリシーは作らない（RLS 有効）。
-- 戻し方：drop table public.escrow_fee_rules;（料金設定は管理画面 /admin/settings で戻せる）

create table if not exists public.escrow_fee_rules (
  id             bigint generated always as identity primary key,
  effective_from timestamptz not null default now(),   -- この規定を新しいエスクロー取引に適用し始めた日時
  rate           numeric(6,4) not null,                -- 料率（0.0100 = 1%）
  cap            integer not null,                     -- 上限額（円・税込）
  payer          text not null default 'buyer' check (payer = 'buyer'),  -- 負担者（買い手のみ。売り手は0円）
  rounding       text not null default 'floor',        -- 端数処理（1円未満切り捨て）
  tax            text not null default 'included',     -- 税込
  note           text,
  created_at     timestamptz not null default now()
);
alter table public.escrow_fee_rules enable row level security;

insert into public.escrow_fee_rules (rate, cap, payer, rounding, tax, note)
select 0.01, 30000, 'buyer', 'floor', 'included',
       'エスクロー利用時のみ・買い手のみ負担・売買代金の1％・上限30,000円・最低手数料なし（2026-12-18 決定）。旧方式：価格帯ごとの定額を売主・買主の双方に適用。'
where not exists (select 1 from public.escrow_fee_rules);

update public.app_settings
set value = (value - 'escrowTiers')
            || jsonb_build_object(
                 'escrowFeeRate',  coalesce(value -> 'escrowFeeRate', to_jsonb(0.01)),
                 'escrowFeeCap',   coalesce(value -> 'escrowFeeCap', to_jsonb(30000)),
                 'escrowFeePayer', 'buyer'
               ),
    updated_at = now()
where key = 'pricing'
  and jsonb_typeof(value) = 'object'
  and (value ? 'escrowTiers' or not (value ? 'escrowFeeRate') or not (value ? 'escrowFeeCap') or value ->> 'escrowFeePayer' is distinct from 'buyer');

comment on column public.escrow_transactions.escrow_fee is
  'エスクロー手数料（買い手負担・円・税込）。取引作成時の規定で計算して記録。2026-12-18 以降の新規取引は売買代金の1％・上限30,000円（1円未満切り捨て）。';
comment on column public.escrow_transactions.seller_fee is
  '売り手負担のエスクロー手数料（受取額から控除・円）。2026-12-18 以降の新規取引は0円（買い手のみ負担）。それ以前の取引は作成時の記録を保持。';
