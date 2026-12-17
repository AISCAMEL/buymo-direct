// 事業者アカウントの区分・審査・同意・切替・課金の状態（C 段階型の確定方針を状態遷移として実装）。法務最終確認前の案。
// DB案：docs/setup/proposed/2026-12-17_ops_c_policy.sql の partner_accounts / partner_status_events。
// 金額は持たない（加盟金・保証金・月額・手数料・単価はすべて未確定）。「いつ・どの料金が動くか」だけを決める。
// 本番の課金処理・DBは変更していない（Preview・テストで動作）。

import { activeCharges, type ChargeKind, type SwitchStep } from './partner-model';

export type PartnerTier = 'registered' | 'listing' | 'franchise_review' | 'franchise';
export const PARTNER_TIER_LABEL: Record<PartnerTier, string> = {
  registered: '無料登録店（審査中）',
  listing: '掲載店',
  franchise_review: '加盟店審査中',
  franchise: '加盟店',
};

export type Screening = 'pending' | 'docs_missing' | 'approved' | 'rejected';
export type SwitchState = 'none' | SwitchStep;
/** 切替の状態の表示名（内部コードを画面に出さない） */
export const SWITCH_STATE_LABEL: Record<SwitchState, string> = {
  none: '—',
  apply: '切替を申請済み',
  disclose: '事前説明中',
  review: '審査中',
  contract: '切替契約済み',
  training: '研修中',
  open: '営業中',
};
export type BillingState = 'free' | 'consent_required' | 'inquiry_billing' | 'inquiry_billing_capped' | 'franchise_fixed' | 'suspended_unpaid';

export const BILLING_LABEL: Record<BillingState, string> = {
  free: '料金なし',
  consent_required: '料金表への同意待ち（料金はまだ）',
  inquiry_billing: '問い合わせごとの成果課金',
  inquiry_billing_capped: '今月の上限に達した（追加の課金なし）',
  franchise_fixed: '加盟店の固定費（額は未確定）',
  suspended_unpaid: '未払いのため掲載を一時停止',
};

export type PartnerAccount = {
  id: string;
  name: string;
  tier: PartnerTier;
  screening: Screening;
  /** 料金表への電子契約の同意（econtract の ConsentRecord の id）。null は未同意 */
  feeConsentId: string | null;
  switchState: SwitchState;
  /** 未払い（請求の期限を過ぎて払われていない） */
  unpaid: boolean;
  /** 今月の課金対象件数と上限（上限は未確定。null は上限なし） */
  monthCount: number;
  monthCap: number | null;
  listedAt?: string | null;
  openedAt?: string | null;
};

export type PartnerEvent =
  | { type: 'screening_docs_missing' }
  | { type: 'screening_approved' }
  | { type: 'screening_rejected' }
  | { type: 'fee_consented'; consentId: string; at: string }
  | { type: 'switch_applied' }
  | { type: 'switch_step'; step: SwitchStep; at: string }
  | { type: 'switch_withdrawn' }
  | { type: 'unpaid' }
  | { type: 'paid' };

/** 状態遷移。C 段階型に反する遷移は例外（例：審査前の同意、同意前の掲載、切替契約前の固定費） */
export function applyEvent(a: PartnerAccount, e: PartnerEvent): PartnerAccount {
  const n: PartnerAccount = { ...a };
  switch (e.type) {
    case 'screening_docs_missing':
      if (a.tier !== 'registered' && a.tier !== 'franchise_review') throw new Error('審査中ではない');
      n.screening = 'docs_missing';
      return n;
    case 'screening_approved':
      if (a.tier === 'registered') { n.screening = 'approved'; return n; } // 掲載は料金表への同意の後
      if (a.tier === 'franchise_review') { n.screening = 'approved'; return n; } // 加盟は切替契約の後
      throw new Error('審査中ではない');
    case 'screening_rejected':
      if (a.tier === 'registered') { n.screening = 'rejected'; return n; }
      if (a.tier === 'franchise_review') { n.tier = 'listing'; n.screening = 'rejected'; n.switchState = 'none'; return n; } // 掲載店のまま
      throw new Error('審査中ではない');
    case 'fee_consented':
      if (a.tier !== 'registered' || a.screening !== 'approved') throw new Error('料金表への同意は審査の通過後');
      n.feeConsentId = e.consentId;
      n.tier = 'listing';
      n.listedAt = e.at;
      return n;
    case 'switch_applied':
      if (a.tier !== 'listing') throw new Error('切替の申請は掲載店から');
      n.tier = 'franchise_review';
      n.screening = 'pending';
      n.switchState = 'apply';
      return n;
    case 'switch_step': {
      if (a.tier !== 'franchise_review' && a.tier !== 'franchise') throw new Error('切替の手続き中ではない');
      if (e.step === 'contract' && a.screening !== 'approved') throw new Error('切替契約は審査の通過後');
      n.switchState = e.step;
      if (e.step === 'open') { n.tier = 'franchise'; n.openedAt = e.at; }
      return n;
    }
    case 'switch_withdrawn':
      if (a.tier !== 'franchise_review') throw new Error('取り下げは切替契約の前まで');
      if (a.switchState === 'contract' || a.switchState === 'training') throw new Error('切替契約の後は解約の手続き（本部担当者）');
      n.tier = 'listing';
      n.switchState = 'none';
      n.screening = 'approved';
      return n;
    case 'unpaid':
      n.unpaid = true;
      return n;
    case 'paid':
      n.unpaid = false;
      return n;
  }
}

/** いま動いている料金（金額なし） */
export function currentCharges(a: PartnerAccount): ChargeKind[] {
  if (a.tier === 'registered') return [];
  if (!a.feeConsentId) return [];
  return activeCharges(a.switchState === 'none' ? 'none' : a.switchState);
}

/** 課金の状態（マイページ・管理画面の表示用） */
export function billingState(a: PartnerAccount): BillingState {
  if (a.unpaid && (a.tier === 'listing' || a.tier === 'franchise_review')) return 'suspended_unpaid';
  if (a.tier === 'registered') return a.screening === 'approved' ? 'consent_required' : 'free';
  if (!a.feeConsentId) return 'consent_required';
  const c = currentCharges(a);
  if (c.includes('monthly') || c.includes('joining_fee')) return 'franchise_fixed';
  if (a.monthCap != null && a.monthCount >= a.monthCap) return 'inquiry_billing_capped';
  return 'inquiry_billing';
}

/** 固定費（加盟金・保証金・月額）が動いているか。切替契約の前は必ず false */
export const hasFixedFee = (a: PartnerAccount) => currentCharges(a).some((k) => k === 'joining_fee' || k === 'deposit' || k === 'monthly');

/** 問い合わせを受けられるか（無料登録・未同意・未払い停止は受けない） */
export function canReceiveInquiry(a: PartnerAccount): boolean {
  if (a.tier === 'registered' || !a.feeConsentId) return false;
  return billingState(a) !== 'suspended_unpaid';
}

/** 立場別マイページのキー */
export function roleKeyFor(a: PartnerAccount): 'registered' | 'listing' | 'franchise_review' | 'franchise' {
  return a.tier;
}

/** 見本（Preview用。実在の店舗ではない） */
export const SAMPLE_PARTNERS: PartnerAccount[] = [
  { id: 'P-001', name: '見本店A（無料登録）', tier: 'registered', screening: 'docs_missing', feeConsentId: null, switchState: 'none', unpaid: false, monthCount: 0, monthCap: null },
  { id: 'P-002', name: '見本店B（審査通過・同意待ち）', tier: 'registered', screening: 'approved', feeConsentId: null, switchState: 'none', unpaid: false, monthCount: 0, monthCap: null },
  { id: 'P-003', name: '見本店C（掲載店）', tier: 'listing', screening: 'approved', feeConsentId: 'C-103', switchState: 'none', unpaid: false, monthCount: 4, monthCap: 20, listedAt: '2026-11-02' },
  { id: 'P-004', name: '見本店D（上限到達）', tier: 'listing', screening: 'approved', feeConsentId: 'C-104', switchState: 'none', unpaid: false, monthCount: 20, monthCap: 20, listedAt: '2026-10-10' },
  { id: 'P-005', name: '見本店E（未払い）', tier: 'listing', screening: 'approved', feeConsentId: 'C-105', switchState: 'none', unpaid: true, monthCount: 2, monthCap: null, listedAt: '2026-09-01' },
  { id: 'P-006', name: '見本店F（加盟店審査中）', tier: 'franchise_review', screening: 'docs_missing', feeConsentId: 'C-106', switchState: 'review', unpaid: false, monthCount: 3, monthCap: null, listedAt: '2026-08-01' },
  { id: 'P-007', name: '見本店G（切替契約済み・研修中）', tier: 'franchise_review', screening: 'approved', feeConsentId: 'C-107', switchState: 'training', unpaid: false, monthCount: 1, monthCap: null, listedAt: '2026-07-01' },
  { id: 'P-008', name: '見本店H（加盟店）', tier: 'franchise', screening: 'approved', feeConsentId: 'C-108', switchState: 'open', unpaid: false, monthCount: 0, monthCap: null, listedAt: '2026-05-01', openedAt: '2026-11-01' },
];
