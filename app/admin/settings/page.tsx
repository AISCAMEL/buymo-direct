import { YenInput } from '@/components/YenInput';
import { requireAdmin } from '@/lib/admin';
import { getPricingConfig, getBankAccount } from '@/lib/settings';
import { Settings, Landmark } from 'lucide-react';
import { savePricingConfig, saveBankAccount } from './actions';
import { escrowFeeRuleOf, franchiseInitialCosts, franchiseMonthlyBreakdown } from '@/lib/pricing-config';
import { escrowFeeRuleLabel, escrowFeeRegularLabel, isEscrowFeeCampaignActive, campaignEndLabel } from '@/lib/escrow-fee';
import { escrowFee } from '@/lib/fees';
import { formatYen } from '@/lib/format';

export const dynamic = 'force-dynamic';

/** 金額の設定欄（1円単位・カンマ区切り） */
function YenField({ name, label, defaultValue, suffix }: { name: string; label: string; defaultValue: number; suffix?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-slate-600">{label}</span>
      <div className="flex items-start gap-1">
        <YenInput name={name} defaultValue={defaultValue} className="input h-9 text-sm" wrapClassName="min-w-0 flex-1" />
        {suffix && <span className="pt-3 text-xs text-slate-400">{suffix}</span>}
      </div>
    </label>
  );
}

function Field({ name, label, defaultValue, suffix, step }: { name: string; label: string; defaultValue: number; suffix?: string; step?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-slate-600">{label}</span>
      <div className="flex items-center gap-1">
        <input name={name} type="number" step={step ?? '1'} min={0} defaultValue={defaultValue} className="input h-9 text-sm" />
        {suffix && <span className="text-xs text-slate-400">{suffix}</span>}
      </div>
    </label>
  );
}

function TextField({ name, label, defaultValue, placeholder }: { name: string; label: string; defaultValue?: string; placeholder?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-slate-600">{label}</span>
      <input name={name} type="text" defaultValue={defaultValue ?? ''} placeholder={placeholder} className="input h-9 text-sm" />
    </label>
  );
}

export default async function AdminSettingsPage() {
  await requireAdmin();
  const c = await getPricingConfig();
  const bank = await getBankAccount();
  const escrowRule = escrowFeeRuleOf(c);
  const fcMonthly = franchiseMonthlyBreakdown(c);
  const fcInitial = franchiseInitialCosts(c);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Settings className="h-6 w-6 text-navy-500" />
        <h1 className="text-2xl font-black">料金・係数の設定</h1>
      </div>
      <p className="text-sm text-slate-500">
        ここで変更した金額・係数は、購入見積り（現金/ローン）やAI保証計算に即時反映されます。
      </p>

      <form action={savePricingConfig} className="space-y-6">
        {/* エスクロー */}
        <section className="card space-y-3 p-5">
          <h2 className="font-bold text-slate-700">エスクロー手数料（買い手・売り手の双方・価格帯ごとの定額・税込）</h2>
          <p className="text-sm text-slate-500">
            エスクロー決済を希望・選択した取引にだけかかります。個人の出品は<strong>買い手・売り手それぞれ同額</strong>（売り手分は送金額から差し引き）。
            車両価格が区分の上限「以下」ならその区分（100万・200万・400万円ちょうどは下の区分）。加盟店の出品の売り手側はこの表を使いません（現行の扱いのまま）。
            変更は新しく作られるエスクロー取引から適用され、作成済みの取引の金額は変わりません。
          </p>
          <div className="grid gap-3 sm:grid-cols-4">
            <YenField name="esc_max1" label="区分1の上限（円以下）" defaultValue={(c.escrowFeeTiers[0]?.max as number) ?? 1000000} />
            <YenField name="esc_max2" label="区分2の上限（円以下）" defaultValue={(c.escrowFeeTiers[1]?.max as number) ?? 2000000} />
            <YenField name="esc_max3" label="区分3の上限（円以下）" defaultValue={(c.escrowFeeTiers[2]?.max as number) ?? 4000000} />
            <div />
            <YenField name="esc_fee1" label="通常：区分1（1者あたり）" defaultValue={c.escrowFeeTiers[0]?.fee ?? 19800} suffix="円" />
            <YenField name="esc_fee2" label="通常：区分2" defaultValue={c.escrowFeeTiers[1]?.fee ?? 39800} suffix="円" />
            <YenField name="esc_fee3" label="通常：区分3" defaultValue={c.escrowFeeTiers[2]?.fee ?? 59800} suffix="円" />
            <YenField name="esc_fee4" label="通常：それ以上" defaultValue={c.escrowFeeTiers[3]?.fee ?? 79800} suffix="円" />
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
            <p className="text-sm font-bold text-rose-700">キャンペーン（エスクロー手数料のみ・名義変更代行／車庫証明代行は対象外）</p>
            <p className="mt-0.5 text-xs text-rose-700">終了日（日本時間・この日を含む）を過ぎると自動で通常料金に戻ります。すぐ通常料金に戻すときは「キャンペーンを適用する」のチェックを外して保存。</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-4">
              <label className="flex items-center gap-2 text-sm font-bold text-slate-700">
                <input type="checkbox" name="esc_cp_enabled" value="1" defaultChecked={c.escrowFeeCampaign.enabled} className="h-4 w-4" />キャンペーンを適用する
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">終了日（この日まで適用）</span>
                <input name="esc_cp_end" type="date" defaultValue={c.escrowFeeCampaign.endDate} className="input h-9 text-sm" />
              </label>
              <TextField name="esc_cp_name" label="キャンペーン名" defaultValue={c.escrowFeeCampaign.name} />
              <div />
              <YenField name="esc_cp_fee1" label="キャンペーン：区分1" defaultValue={c.escrowFeeCampaign.tiers[0]?.fee ?? 9900} suffix="円" />
              <YenField name="esc_cp_fee2" label="キャンペーン：区分2" defaultValue={c.escrowFeeCampaign.tiers[1]?.fee ?? 19900} suffix="円" />
              <YenField name="esc_cp_fee3" label="キャンペーン：区分3" defaultValue={c.escrowFeeCampaign.tiers[2]?.fee ?? 29900} suffix="円" />
              <YenField name="esc_cp_fee4" label="キャンペーン：それ以上" defaultValue={c.escrowFeeCampaign.tiers[3]?.fee ?? 39900} suffix="円" />
            </div>
            <p className="mt-2 text-xs font-bold text-rose-700">
              現在：{isEscrowFeeCampaignActive(escrowRule) ? `キャンペーン適用中（${campaignEndLabel(escrowRule.campaign)}まで）` : 'キャンペーンなし（通常料金）'}
            </p>
          </div>
          <p className="text-xs text-slate-500">
            現在適用される金額：{escrowFeeRuleLabel(escrowRule)}。通常料金：{escrowFeeRegularLabel(escrowRule)}。例）50万円 → 各{formatYen(escrowFee(500_000, c))}／100万円 → 各{formatYen(escrowFee(1_000_000, c))}／138万円 → 各{formatYen(escrowFee(1_380_000, c))}／400万円 → 各{formatYen(escrowFee(4_000_000, c))}／500万円 → 各{formatYen(escrowFee(5_000_000, c))}
          </p>
          <p className="text-xs text-slate-400">※ 掲載店・加盟店の問い合わせ課金とは別の料金です（問い合わせ課金の設定は運用画面で扱い、ここでは変わりません）。</p>
        </section>

        {/* ローン */}
        <section className="card space-y-3 p-5">
          <h2 className="font-bold text-slate-700">ローン手数料</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field name="loan_rate_pct" label="料率" defaultValue={Math.round(c.loanRate * 1000) / 10} suffix="%" step="0.1" />
            <YenField name="loan_fee_min" label="下限額" defaultValue={c.loanFeeMin} suffix="円" />
          </div>
        </section>

        {/* 名義変更 */}
        <section className="card space-y-3 p-5">
          <h2 className="font-bold text-slate-700">名義変更代行</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <YenField name="transfer_normal" label="普通車" defaultValue={c.transferNormal} suffix="円" />
            <YenField name="transfer_kei" label="軽自動車" defaultValue={c.transferKei} suffix="円" />
          </div>
        </section>

        {/* 保証（PDF料金表の調整） */}
        <section className="card space-y-3 p-5">
          <h2 className="font-bold text-slate-700">故障保証（料金表の調整）</h2>
          <p className="text-xs text-slate-500">
            保証料は国産・輸入車のPDF料金表（税込）で自動計算されます。ここでは全体に対する<strong>上乗せ／割引（％）</strong>だけを調整できます。
            例）<strong>+10</strong>＝1割上乗せ、<strong>-5</strong>＝5%割引、<strong>0</strong>＝料金表どおり。
          </p>
          <label className="block max-w-xs">
            <span className="mb-1 block text-xs font-bold text-slate-600">保証料の調整</span>
            <div className="flex items-center gap-1">
              <input name="w_adjust_pct" type="number" step="0.5" min={-100} max={1000} defaultValue={c.warrantyAdjustPercent} className="input h-9 text-sm" />
              <span className="text-xs text-slate-400">%（マイナスで割引）</span>
            </div>
          </label>
        </section>

        {/* 保証（旧・計算式フォールバック） */}
        <section className="card space-y-3 p-5">
          <h2 className="font-bold text-slate-700">故障保証（旧・計算式フォールバック）</h2>
          <p className="text-xs text-slate-400">※ 料金表に該当が無い場合の予備計算です。通常は上の「料金表の調整」を使います。</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <YenField name="w_base_kei" label="基本料 軽（6ヶ月）" defaultValue={c.warrantyBaseKei} suffix="円" />
            <YenField name="w_base_dom" label="基本料 国産（6ヶ月）" defaultValue={c.warrantyBaseDomestic} suffix="円" />
            <YenField name="w_base_imp" label="基本料 輸入（6ヶ月）" defaultValue={c.warrantyBaseImport} suffix="円" />
            <Field name="w_age_free" label="年式：無加算の年数" defaultValue={c.warrantyAgeFreeYears} suffix="年まで" />
            <Field name="w_age_step_pct" label="年式：1年ごと加算" defaultValue={Math.round(c.warrantyAgeStep * 1000) / 10} suffix="%" step="0.1" />
            <YenField name="w_cap" label="保証料の上限" defaultValue={c.warrantyCap} suffix="円" />
            <Field name="w_km_free" label="距離：無加算のkm" defaultValue={c.warrantyMileageFreeKm} suffix="kmまで" />
            <Field name="w_km_step_pct" label="距離：1万kmごと加算" defaultValue={Math.round(c.warrantyMileageStep * 1000) / 10} suffix="%" step="0.1" />
          </div>
          <p className="text-xs text-slate-400">期間係数（6ヶ月=1.0／12ヶ月=1.7／24ヶ月=2.4）は固定です。</p>
        </section>

        {/* 加盟店の手数料（価格帯ごと・税別） */}
        <section className="card space-y-3 p-5">
          <h2 className="font-bold text-slate-700">加盟店の手数料（価格帯ごと・税別）</h2>
          <p className="text-xs text-slate-500">BUYMOダイレクトで売れた車（売価で判定。利益の%はかけません）</p>
          <p className="text-xs text-amber-700">※ この表は現在、エスクロー取引の売主受取額からの控除には使っていません（加盟店の出品の売り手側エスクロー手数料は現行の扱いのまま。成約報酬は加盟店の業販レートで別計上）。</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <YenField name="dsf_max1" label="区分1の上限（円未満）" defaultValue={(c.directSaleFeeTiers[0]?.max as number) ?? 500000} />
            <YenField name="dsf_fee1" label="区分1の手数料" defaultValue={c.directSaleFeeTiers[0]?.fee ?? 10000} suffix="円" />
            <YenField name="dsf_max2" label="区分2の上限（円未満）" defaultValue={(c.directSaleFeeTiers[1]?.max as number) ?? 1000000} />
            <YenField name="dsf_fee2" label="区分2の手数料" defaultValue={c.directSaleFeeTiers[1]?.fee ?? 20000} suffix="円" />
            <YenField name="dsf_max3" label="区分3の上限（円未満）" defaultValue={(c.directSaleFeeTiers[2]?.max as number) ?? 2000000} />
            <YenField name="dsf_fee3" label="区分3の手数料" defaultValue={c.directSaleFeeTiers[2]?.fee ?? 30000} suffix="円" />
            <YenField name="dsf_fee4" label="それ以上の手数料" defaultValue={c.directSaleFeeTiers[3]?.fee ?? 50000} suffix="円" />
          </div>
          <p className="pt-2 text-xs text-slate-500">本部からの案件紹介料（成約した買取額で判定。全国の加盟店ページからの直接相談は手数料なし）</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <YenField name="hrf_max1" label="区分1の上限（円未満）" defaultValue={(c.hqReferralFeeTiers[0]?.max as number) ?? 300000} />
            <YenField name="hrf_fee1" label="区分1の紹介料" defaultValue={c.hqReferralFeeTiers[0]?.fee ?? 10000} suffix="円" />
            <YenField name="hrf_max2" label="区分2の上限（円未満）" defaultValue={(c.hqReferralFeeTiers[1]?.max as number) ?? 1000000} />
            <YenField name="hrf_fee2" label="区分2の紹介料" defaultValue={c.hqReferralFeeTiers[1]?.fee ?? 20000} suffix="円" />
            <YenField name="hrf_max3" label="区分3の上限（円未満）" defaultValue={(c.hqReferralFeeTiers[2]?.max as number) ?? 2000000} />
            <YenField name="hrf_fee3" label="区分3の紹介料" defaultValue={c.hqReferralFeeTiers[2]?.fee ?? 30000} suffix="円" />
            <YenField name="hrf_fee4" label="それ以上の紹介料" defaultValue={c.hqReferralFeeTiers[3]?.fee ?? 50000} suffix="円" />
          </div>
        </section>

        {/* 加盟・会員・オークション */}
        <section className="card space-y-3 p-5">
          <h2 className="font-bold text-slate-700">加盟・有料会員・オークション</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <YenField name="membership_monthly" label="有料会員 月額＝会費（税別）" defaultValue={c.membershipMonthlyFee} suffix="円" />
            <YenField name="franchise_system_fee" label="システム利用料 月額（税別・加盟店の月額の内数）" defaultValue={c.franchiseSystemFee} suffix="円" />
            <YenField name="joining_fee" label="加盟金（初回・税別）" defaultValue={c.joiningFee} suffix="円" />
            <YenField name="franchise_training_fee" label="研修費（初回・税別）" defaultValue={c.franchiseTrainingFee} suffix="円" />
            <YenField name="franchise_support_fee" label="開業サポート費（初回・税込）" defaultValue={c.franchiseSupportFee} suffix="円" />
            <YenField name="franchise_deposit" label="保証金（税込）" defaultValue={c.franchiseDeposit} suffix="円" />
            <Field name="square_surcharge_pct" label="カード決済の上乗せ率" defaultValue={Math.round(c.squareSurchargeRate * 1000) / 10} suffix="%" step="0.1" />
            <YenField name="auction_listing_fee" label="オークション出品料（1台）" defaultValue={c.auctionListingFee} suffix="円" />
            <Field name="deal_commission_pct" label="成約手数料率（利益に対して）" defaultValue={Math.round(c.dealCommissionRate * 1000) / 10} suffix="%" step="0.1" />
            <Field name="advance_commission_pct" label="本部が立て替えた車の手数料率（利益に対して）" defaultValue={Math.round(c.advanceCommissionRate * 1000) / 10} suffix="%" step="0.1" />
          </div>
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            加盟時の合計（税込）：{fcInitial.rows.map((r) => `${r.label} ${formatYen(r.amount)}`).join('＋')}＝<strong>{formatYen(fcInitial.total)}</strong>
            <span className="block text-xs text-slate-400">加盟申込の請求額・契約書の下書き・/franchise の表示に使います。/lp/fc・/fc・/seminar の金額は文面に書いてあるため、変えるときはページも直してください。</span>
          </p>
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            加盟店の月額（税別）：有料会員 月額 {formatYen(fcMonthly.membership)}＋システム利用料 {formatYen(fcMonthly.system)}＝<strong>{formatYen(fcMonthly.total)}</strong>
            <span className="block text-xs text-slate-400">システム利用料は月額の内数です（会費とシステム利用料の合計が月額。別々に足し直さない）。</span>
          </p>
          <p className="text-xs text-slate-400">
            ※ カード決済の上乗せは<strong>加盟金（税込）のクレジット払い時のみ</strong>適用。研修費・開業サポート費・保証金・月会費は上乗せなし。
            加盟店の<strong>出品料・成約手数料は別途（金額・率は未指定）</strong>。上のオークション出品料・成約手数料率は、オークション代行の決算書と加盟店向け画面で使う運用値です（確定条件ではありません。金額・率が決まったらここで設定してください）。
          </p>
        </section>

        <div className="flex justify-end">
          <button type="submit" className="btn-accent px-8">設定を保存する</button>
        </div>
      </form>

      {/* 保全口座（銀行振込の振込先） */}
      <div className="flex items-center gap-2 pt-2">
        <Landmark className="h-5 w-5 text-navy-500" />
        <h2 className="text-lg font-black">保全口座（銀行振込の振込先）</h2>
      </div>
      <p className="text-sm text-slate-500">
        ここに登録した口座が、買い手の取引画面に「お振込先」として表示されます。高額取引は銀行振込でエスクロー保全します。
      </p>
      <form action={saveBankAccount} className="card space-y-3 p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField name="bank_name" label="銀行名" defaultValue={bank.bankName} placeholder="例）みずほ銀行" />
          <TextField name="branch_name" label="支店名" defaultValue={bank.branchName} placeholder="例）いわき支店" />
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-600">口座種別</span>
            <select name="account_type" defaultValue={bank.accountType || '普通'} className="input h-9 text-sm">
              <option value="普通">普通</option>
              <option value="当座">当座</option>
            </select>
          </label>
          <TextField name="account_number" label="口座番号" defaultValue={bank.accountNumber} placeholder="例）1234567" />
          <TextField name="account_holder" label="口座名義" defaultValue={bank.accountHolder} placeholder="例）ゴウドウガイシャアイズ" />
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-slate-600">補足（任意）</span>
          <input name="bank_note" type="text" defaultValue={bank.note} placeholder="例）振込手数料は買い手様ご負担でお願いします" className="input h-9 text-sm" />
        </label>
        <div className="flex justify-end">
          <button type="submit" className="btn-accent px-8">保全口座を保存する</button>
        </div>
      </form>
    </div>
  );
}
