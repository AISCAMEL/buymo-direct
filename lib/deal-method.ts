
// 個人の出品の「取引の方法」。出品者が選び、車のページで買い手に見せる。
export type DealMethod = 'direct' | 'escrow' | 'either';

export const DEAL_METHODS: { value: DealMethod; title: string; note: string }[] = [
  { value: 'direct', title: '直接やりとり（手数料0円）', note: '買い手とサイト内のメッセージで、ご自身でやりとりします。代金の受け渡しや名義変更も当事者どうしで行います。' },
  { value: 'escrow', title: 'エスクロー（代金保全・名義変更代行つき）', note: `代金はBUYMOがいったんお預かりし、名義変更まで見守ります。エスクロー手数料は買い手・売り手の双方から同額（車両価格に応じた定額・税込。2027年3月31日まではリリースキャンペーンで半額）で、売り手の分は受け取りから差し引きます。名義変更代行は必須（買い手負担）です。` },
  { value: 'either', title: '買い手と相談して決める', note: 'どちらでも対応します。買い手の希望に合わせて決めます。' },
];

export function isDealMethod(v: unknown): v is DealMethod {
  return v === 'direct' || v === 'escrow' || v === 'either';
}

export function dealMethodLabel(v: unknown): string {
  return DEAL_METHODS.find((d) => d.value === v)?.title ?? '買い手と相談して決める';
}
