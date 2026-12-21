-- @verify pricing_settings_history(id,key,value_before,value_after,reason,created_at)
-- エスクロー手数料を「買い手・売り手の双方から価格帯定額」に戻し、リリースキャンペーン（半額）を設定する（2026-12-21 本人決定）。
--   通常：車両価格100万円まで各19,800円／200万円まで各39,800円／400万円まで各59,800円／それ以上各79,800円（境界ちょうどは下の帯）
--   キャンペーン：2027-03-31（日本時間）まで各9,900／19,900／29,900／39,900円。2027-04-01 00:00 JST から通常料金に自動で戻る。
-- 計算はアプリ側（lib/escrow-fee.ts）。アプリは保存値に escrowFeeTiers / escrowFeeCampaign が無ければ同じ既定値を使うため、
-- このファイルが未適用でも表示・請求の金額は変わらない（保存値を明示しておき、管理画面から変更・OFFできるようにするためのもの）。
--
-- このファイルがすること（追加のみ・破壊的な操作なし）：
--   1) 料金設定の変更履歴の表 pricing_settings_history を作る（変更前・変更後の値を残す）。
--   2) app_settings.key='pricing' に escrowFeeTiers / escrowFeeCampaign が無いときだけ追加し、変更前後を 1) に記録する。
--      既に保存されていれば上書きしない（管理画面での変更を尊重）。旧方式のキー（escrowTiers・escrowFeeRate など）は消さない
--      （アプリは読まない）。pricing の行が無ければ何もしない（既定値で動く）。
--   3) escrow_transactions.escrow_fee / seller_fee の列コメントを新しい規定に合わせる。
-- 変更しないもの：取引ごとに記録済みの手数料（過去の取引は遡って変えない）、加盟店の別表（directSaleFeeTiers）、問い合わせ課金。
-- 読み書きはサーバー（service role）だけ。ポリシーは作らない（RLS 有効）。
--
-- 戻し方（料金設定を変更前に戻す。表は残しても害はない）：
--   update public.app_settings s set value = h.value_before, updated_at = now()
--   from (select value_before from public.pricing_settings_history
--         where key = 'pricing' and reason like '20240812%' order by id desc limit 1) h
--   where s.key = 'pricing';
-- キャンペーンだけ止める場合は管理画面 /admin/settings の「キャンペーンを適用する」を外して保存する。

create table if not exists public.pricing_settings_history (
  id           bigint generated always as identity primary key,
  key          text not null,
  value_before jsonb,
  value_after  jsonb,
  reason       text,
  created_at   timestamptz not null default now()
);
alter table public.pricing_settings_history enable row level security;

with cur as (
  select key, value
  from public.app_settings
  where key = 'pricing'
    and jsonb_typeof(value) = 'object'
    and not (value ? 'escrowFeeTiers' and value ? 'escrowFeeCampaign')
  for update
),
upd as (
  update public.app_settings s
  set value = s.value || jsonb_build_object(
        'escrowFeeTiers', coalesce(s.value -> 'escrowFeeTiers',
          '[{"max":1000000,"fee":19800},{"max":2000000,"fee":39800},{"max":4000000,"fee":59800},{"max":null,"fee":79800}]'::jsonb),
        'escrowFeeCampaign', coalesce(s.value -> 'escrowFeeCampaign',
          '{"enabled":true,"endDate":"2027-03-31","name":"BUYMO Direct リリースキャンペーン","tiers":[{"max":1000000,"fee":9900},{"max":2000000,"fee":19900},{"max":4000000,"fee":29900},{"max":null,"fee":39900}]}'::jsonb)
      ),
      updated_at = now()
  from cur
  where s.key = cur.key
  returning s.key, cur.value as value_before, s.value as value_after
)
insert into public.pricing_settings_history (key, value_before, value_after, reason)
select key, value_before, value_after,
       '20240812 エスクロー手数料：双方・価格帯定額＋リリースキャンペーン（2027-03-31まで半額）を保存値に追加（2026-12-21 本人決定）'
from upd;

comment on column public.escrow_transactions.escrow_fee is
  'エスクロー手数料（買い手負担・円・税込）。取引作成時の規定で計算して記録：価格帯定額 各19,800／39,800／59,800／79,800円（2027-03-31まではキャンペーンで半額）。';
comment on column public.escrow_transactions.seller_fee is
  'エスクロー手数料（売り手負担・送金額から控除・円）。個人の出品は買い手と同額、加盟店の出品は0。取引作成時に記録し、過去分は保持。';
