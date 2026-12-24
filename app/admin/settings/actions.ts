'use server';

import { normalizeYen } from '@/lib/yen';
import { revalidatePath } from 'next/cache';
import { adminContext, logAdminChange } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { getPricingConfig, getBankAccount, type BankAccount } from '@/lib/settings';
import { mergePricingConfig, type PricingConfig } from '@/lib/pricing-config';

const n = (fd: FormData, key: string, fallback: number): number => {
  const v = Number(normalizeYen(fd.get(key))); // カンマ付きでも受け取る（％・年・km の小数はそのまま）
  return Number.isFinite(v) && v >= 0 ? v : fallback;
};
// 符号あり（割引でマイナス可）
const sn = (fd: FormData, key: string, fallback: number): number => {
  const v = Number(fd.get(key));
  return Number.isFinite(v) ? v : fallback;
};

/** 料金・係数設定を保存（管理者のみ）。%入力は小数に変換して保存。 */
export async function savePricingConfig(formData: FormData): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;
  const before = await getPricingConfig();

  const bt = before.escrowFeeTiers;
  const escTiers = [
    { max: Math.floor(n(formData, 'esc_max1', bt[0]?.max ?? 1_000_000)), fee: Math.floor(n(formData, 'esc_fee1', bt[0]?.fee ?? 19800)) },
    { max: Math.floor(n(formData, 'esc_max2', bt[1]?.max ?? 2_000_000)), fee: Math.floor(n(formData, 'esc_fee2', bt[1]?.fee ?? 39800)) },
    { max: Math.floor(n(formData, 'esc_max3', bt[2]?.max ?? 4_000_000)), fee: Math.floor(n(formData, 'esc_fee3', bt[2]?.fee ?? 59800)) },
    { max: null, fee: Math.floor(n(formData, 'esc_fee4', bt[3]?.fee ?? 79800)) },
  ];

  // フォームにある項目のみ上書き。フォーム外の設定（手数料/締め/有料会員 等）は既存値を維持。
  const cfg: PricingConfig = mergePricingConfig({
    ...before,
    // エスクロー手数料：価格帯ごとの定額（買い手・売り手それぞれ同額・税込）。不正な並びは mergePricingConfig で既定値に戻る。
    escrowFeeTiers: escTiers,
    // キャンペーン：ON/OFF・終了日（日本時間・この日を含む）・金額（境界は通常と同じ）。
    escrowFeeCampaign: {
      enabled: formData.get('esc_cp_enabled') === '1',
      endDate: String(formData.get('esc_cp_end') || before.escrowFeeCampaign.endDate),
      name: String(formData.get('esc_cp_name') || before.escrowFeeCampaign.name),
      tiers: escTiers.map((t, i) => ({ max: t.max, fee: Math.floor(n(formData, `esc_cp_fee${i + 1}`, before.escrowFeeCampaign.tiers[i]?.fee ?? t.fee)) })),
    },
    loanRate: n(formData, 'loan_rate_pct', 3.6) / 100,
    loanFeeMin: n(formData, 'loan_fee_min', 11000),
    transferNormal: n(formData, 'transfer_normal', 19800),
    transferKei: n(formData, 'transfer_kei', 13200),
    warrantyBaseKei: n(formData, 'w_base_kei', 12000),
    warrantyBaseDomestic: n(formData, 'w_base_dom', 18000),
    warrantyBaseImport: n(formData, 'w_base_imp', 40000),
    warrantyAgeFreeYears: n(formData, 'w_age_free', 3),
    warrantyAgeStep: n(formData, 'w_age_step_pct', 8) / 100,
    warrantyMileageFreeKm: n(formData, 'w_km_free', 50000),
    warrantyMileageStep: n(formData, 'w_km_step_pct', 5) / 100,
    warrantyCap: n(formData, 'w_cap', 150000),
    warrantyAdjustPercent: sn(formData, 'w_adjust_pct', 0),
    // 加盟・会員・オークション
    membershipMonthlyFee: n(formData, 'membership_monthly', before.membershipMonthlyFee),
    joiningFee: n(formData, 'joining_fee', before.joiningFee),
    franchiseTrainingFee: n(formData, 'franchise_training_fee', before.franchiseTrainingFee),
    franchiseSupportFee: n(formData, 'franchise_support_fee', before.franchiseSupportFee),
    franchiseSystemFee: n(formData, 'franchise_system_fee', before.franchiseSystemFee),
    franchiseDeposit: n(formData, 'franchise_deposit', before.franchiseDeposit),
    squareSurchargeRate: n(formData, 'square_surcharge_pct', 3.6) / 100,
    auctionListingFee: n(formData, 'auction_listing_fee', before.auctionListingFee),
    dealCommissionRate: n(formData, 'deal_commission_pct', before.dealCommissionRate * 100) / 100,
    advanceCommissionRate: n(formData, 'advance_commission_pct', 50) / 100,
    directSaleFeeTiers: [
      { max: n(formData, 'dsf_max1', 500_000), fee: n(formData, 'dsf_fee1', 10000) },
      { max: n(formData, 'dsf_max2', 1_000_000), fee: n(formData, 'dsf_fee2', 20000) },
      { max: n(formData, 'dsf_max3', 2_000_000), fee: n(formData, 'dsf_fee3', 30000) },
      { max: null, fee: n(formData, 'dsf_fee4', 50000) },
    ],
    hqReferralFeeTiers: [
      { max: n(formData, 'hrf_max1', 300_000), fee: n(formData, 'hrf_fee1', 10000) },
      { max: n(formData, 'hrf_max2', 1_000_000), fee: n(formData, 'hrf_fee2', 20000) },
      { max: n(formData, 'hrf_max3', 2_000_000), fee: n(formData, 'hrf_fee3', 30000) },
      { max: null, fee: n(formData, 'hrf_fee4', 50000) },
    ],
  });

  try {
    const service = createServiceClient();
    await service.from('app_settings').upsert({ key: 'pricing', value: cfg, updated_at: new Date().toISOString() });
    await logAdminChange(ctx, 'pricing.update', 'settings', null, before, cfg, '料金・係数設定の変更');
  } catch (err) {
    console.error('[settings] 保存に失敗:', err instanceof Error ? err.message : err);
  }

  revalidatePath('/admin/settings');
  revalidatePath('/escrow');
  revalidatePath('/tokushoho');
  revalidatePath('/loan/apply');
  revalidatePath('/');
  revalidatePath('/questions');
  revalidatePath('/transfer');
  revalidatePath('/listings', 'layout');
  revalidatePath('/membership');
  revalidatePath('/franchise');
  revalidatePath('/dealer/auctions');
}

/** エスクロー保全口座（銀行振込の振込先）を保存（管理者のみ）。 */
export async function saveBankAccount(formData: FormData): Promise<void> {
  const ctx = await adminContext();
  if (!ctx) return;
  const s = (key: string) => String(formData.get(key) ?? '').trim().slice(0, 200);
  const before = await getBankAccount();
  const value: BankAccount = {
    bankName: s('bank_name'),
    branchName: s('branch_name'),
    accountType: s('account_type') || '普通',
    accountNumber: s('account_number'),
    accountHolder: s('account_holder'),
    note: s('bank_note'),
  };
  try {
    const service = createServiceClient();
    await service.from('app_settings').upsert({ key: 'bank_account', value, updated_at: new Date().toISOString() });
    await logAdminChange(ctx, 'bank_account.update', 'settings', null, before, value, '保全口座情報の変更');
  } catch (err) {
    console.error('[settings] 保全口座の保存に失敗:', err instanceof Error ? err.message : err);
  }
  revalidatePath('/admin/settings');
}
