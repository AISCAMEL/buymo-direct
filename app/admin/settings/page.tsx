import { requireAdmin } from '@/lib/admin';
import { getPricingConfig, getBankAccount } from '@/lib/settings';
import { Settings, Landmark } from 'lucide-react';
import { savePricingConfig, saveBankAccount } from './actions';
import { escrowFeeRuleOf, franchiseMonthlyBreakdown } from '@/lib/pricing-config';
import { escrowFeeRatePercent, escrowFeeRuleLabel, ESCROW_FEE_ROUNDING_LABEL } from '@/lib/escrow-fee';
import { escrowFee } from '@/lib/fees';
import { formatYen } from '@/lib/format';

export const dynamic = 'force-dynamic';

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
          <h2 className="font-bold text-slate-700">エスクロー手数料（買い手のみ負担・料率と上限）</h2>
          <p className="text-sm text-slate-500">
            エスクロー決済を希望・選択した取引にだけかかります。<strong>買い手のみ負担</strong>（売り手は0円）で、
            売買代金 × 料率（税込・{ESCROW_FEE_ROUNDING_LABEL}・最低手数料なし）を上限額で頭打ちにします。
            変更は新しく作られるエスクロー取引から適用され、作成済みの取引の金額は変わりません。
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field name="esc_rate_pct" label="料率" defaultValue={Number(escrowFeeRatePercent(escrowRule))} suffix="%" step="0.01" />
            <Field name="esc_cap" label="上限額（税込）" defaultValue={c.escrowFeeCap} suffix="円" />
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-slate-600">負担者</span>
              <select name="esc_payer" defaultValue="buyer" className="input h-9 text-sm">
                <option value="buyer">買い手（売り手は0円）</option>
              </select>
            </label>
          </div>
          <p className="text-xs text-slate-500">
            現在の設定：{escrowFeeRuleLabel(escrowRule)}・買い手負担。例）50万円 → {formatYen(escrowFee(500_000, c))}／100万円 → {formatYen(escrowFee(1_000_000, c))}／300万円 → {formatYen(escrowFee(3_000_000, c))}／500万円 → {formatYen(escrowFee(5_000_000, c))}
          </p>
          <p className="text-xs text-slate-400">※ 掲載店・加盟店の問い合わせ課金とは別の料金です（問い合わせ課金の設定は運用画面で扱い、ここでは変わりません）。</p>
        </section>

        {/* ローン */}
        <section className="card space-y-3 p-5">
          <h2 className="font-bold text-slate-700">ローン手数料</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field name="loan_rate_pct" label="料率" defaultValue={Math.round(c.loanRate * 1000) / 10} suffix="%" step="0.1" />
            <Field name="loan_fee_min" label="下限額" defaultValue={c.loanFeeMin} suffix="円" />
          </div>
        </section>

        {/* 名義変更 */}
        <section className="card space-y-3 p-5">
          <h2 className="font-bold text-slate-700">名義変更代行</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field name="transfer_normal" label="普通車" defaultValue={c.transferNormal} suffix="円" />
            <Field name="transfer_kei" label="軽自動車" defaultValue={c.transferKei} suffix="円" />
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
            <Field name="w_base_kei" label="基本料 軽（6ヶ月）" defaultValue={c.warrantyBaseKei} suffix="円" />
            <Field name="w_base_dom" label="基本料 国産（6ヶ月）" defaultValue={c.warrantyBaseDomestic} suffix="円" />
            <Field name="w_base_imp" label="基本料 輸入（6ヶ月）" defaultValue={c.warrantyBaseImport} suffix="円" />
            <Field name="w_age_free" label="年式：無加算の年数" defaultValue={c.warrantyAgeFreeYears} suffix="年まで" />
            <Field name="w_age_step_pct" label="年式：1年ごと加算" defaultValue={Math.round(c.warrantyAgeStep * 1000) / 10} suffix="%" step="0.1" />
            <Field name="w_cap" label="保証料の上限" defaultValue={c.warrantyCap} suffix="円" />
            <Field name="w_km_free" label="距離：無加算のkm" defaultValue={c.warrantyMileageFreeKm} suffix="kmまで" />
            <Field name="w_km_step_pct" label="距離：1万kmごと加算" defaultValue={Math.round(c.warrantyMileageStep * 1000) / 10} suffix="%" step="0.1" />
          </div>
          <p className="text-xs text-slate-400">期間係数（6ヶ月=1.0／12ヶ月=1.7／24ヶ月=2.4）は固定です。</p>
        </section>

        {/* 加盟店の手数料（価格帯ごと・税別） */}
        <section className="card space-y-3 p-5">
          <h2 className="font-bold text-slate-700">加盟店の手数料（価格帯ごと・税別）</h2>
          <p className="text-xs text-slate-500">BUYMOダイレクトで売れた車（売価で判定。利益の%はかけません）</p>
          <p className="text-xs text-amber-700">※ 2026-12-18 以降、エスクロー取引の売主受取額からは控除しません（エスクロー手数料は買い手のみ負担・売り手0円のため）。</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field name="dsf_max1" label="区分1の上限（円未満）" defaultValue={(c.directSaleFeeTiers[0]?.max as number) ?? 500000} />
            <Field name="dsf_fee1" label="区分1の手数料" defaultValue={c.directSaleFeeTiers[0]?.fee ?? 10000} suffix="円" />
            <Field name="dsf_max2" label="区分2の上限（円未満）" defaultValue={(c.directSaleFeeTiers[1]?.max as number) ?? 1000000} />
            <Field name="dsf_fee2" label="区分2の手数料" defaultValue={c.directSaleFeeTiers[1]?.fee ?? 20000} suffix="円" />
            <Field name="dsf_max3" label="区分3の上限（円未満）" defaultValue={(c.directSaleFeeTiers[2]?.max as number) ?? 2000000} />
            <Field name="dsf_fee3" label="区分3の手数料" defaultValue={c.directSaleFeeTiers[2]?.fee ?? 30000} suffix="円" />
            <Field name="dsf_fee4" label="それ以上の手数料" defaultValue={c.directSaleFeeTiers[3]?.fee ?? 50000} suffix="円" />
          </div>
          <p className="pt-2 text-xs text-slate-500">本部からの案件紹介料（成約した買取額で判定。全国の加盟店ページからの直接相談は手数料なし）</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field name="hrf_max1" label="区分1の上限（円未満）" defaultValue={(c.hqReferralFeeTiers[0]?.max as number) ?? 300000} />
            <Field name="hrf_fee1" label="区分1の紹介料" defaultValue={c.hqReferralFeeTiers[0]?.fee ?? 10000} suffix="円" />
            <Field name="hrf_max2" label="区分2の上限（円未満）" defaultValue={(c.hqReferralFeeTiers[1]?.max as number) ?? 1000000} />
            <Field name="hrf_fee2" label="区分2の紹介料" defaultValue={c.hqReferralFeeTiers[1]?.fee ?? 20000} suffix="円" />
            <Field name="hrf_max3" label="区分3の上限（円未満）" defaultValue={(c.hqReferralFeeTiers[2]?.max as number) ?? 2000000} />
            <Field name="hrf_fee3" label="区分3の紹介料" defaultValue={c.hqReferralFeeTiers[2]?.fee ?? 30000} suffix="円" />
            <Field name="hrf_fee4" label="それ以上の紹介料" defaultValue={c.hqReferralFeeTiers[3]?.fee ?? 50000} suffix="円" />
          </div>
        </section>

        {/* 加盟・会員・オークション */}
        <section className="card space-y-3 p-5">
          <h2 className="font-bold text-slate-700">加盟・有料会員・オークション</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field name="membership_monthly" label="有料会員 月額＝会費（税別）" defaultValue={c.membershipMonthlyFee} suffix="円" />
            <Field name="franchise_system_fee" label="システム利用料 月額（税別・加盟店の月額の内数）" defaultValue={c.franchiseSystemFee} suffix="円" />
            <Field name="joining_fee" label="買取加盟金（初回・税別）" defaultValue={c.joiningFee} suffix="円" />
            <Field name="franchise_deposit" label="保証金（税込）" defaultValue={c.franchiseDeposit} suffix="円" />
            <Field name="square_surcharge_pct" label="カード決済の上乗せ率" defaultValue={Math.round(c.squareSurchargeRate * 1000) / 10} suffix="%" step="0.1" />
            <Field name="auction_listing_fee" label="オークション出品料（1台）" defaultValue={c.auctionListingFee} suffix="円" />
            <Field name="deal_commission_pct" label="成約手数料率（利益に対して）" defaultValue={Math.round(c.dealCommissionRate * 1000) / 10} suffix="%" step="0.1" />
            <Field name="advance_commission_pct" label="本部が立て替えた車の手数料率（利益に対して）" defaultValue={Math.round(c.advanceCommissionRate * 1000) / 10} suffix="%" step="0.1" />
          </div>
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            加盟店の月額（税別）：有料会員 月額 {formatYen(fcMonthly.membership)}＋システム利用料 {formatYen(fcMonthly.system)}＝<strong>{formatYen(fcMonthly.total)}</strong>
            <span className="block text-xs text-slate-400">システム利用料は月額の内数です（会費とシステム利用料の合計が月額。別々に足し直さない）。</span>
          </p>
          <p className="text-xs text-slate-400">
            ※ カード決済の上乗せは<strong>買取加盟金のクレジット払い時のみ</strong>適用。月会費は上乗せなし。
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
