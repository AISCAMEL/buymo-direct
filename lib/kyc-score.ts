// 本人確認の審査で見る参考情報。書類の中身は機械で読んでいないため、点数や合否は出さない。
// 承認・差し戻しは、必ず人が書類を見て決める。

export interface KycReferenceInput {
  hasSelfie: boolean;
  phoneVerified: boolean;
  accountAgeDays: number;
  completedDeals: number;
  /** この会員への通報の件数 */
  reports: number;
  /** 取引メッセージの重大な検知の件数 */
  severeFlags: number;
}

export type KycReferenceItem = { label: string; value: string; caution: boolean };

export function kycReference(i: KycReferenceInput): KycReferenceItem[] {
  return [
    { label: '自撮り', value: i.hasSelfie ? '提出あり' : '提出なし', caution: !i.hasSelfie },
    { label: '電話番号の確認', value: i.phoneVerified ? '済み' : 'まだ', caution: !i.phoneVerified },
    { label: '会員登録から', value: `${i.accountAgeDays}日`, caution: i.accountAgeDays < 3 },
    { label: '完了した取引', value: `${i.completedDeals}件`, caution: false },
    { label: '通報された件数', value: `${i.reports}件`, caution: i.reports > 0 },
    { label: 'メッセージの重大な検知', value: `${i.severeFlags}件`, caution: i.severeFlags > 0 },
  ];
}
