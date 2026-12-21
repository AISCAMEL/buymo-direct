// エスクロー手数料の計算（表示・契約・明細・管理画面で共通に使う唯一の計算）。
//
// 決定内容（2026-12-21・本人決定）
// - エスクロー手数料は買い手・売り手の両方からいただく。個人間取引は双方同額（税込・定額）。
//     車両価格 100万円まで   … 各 19,800円
//     車両価格 200万円まで   … 各 39,800円
//     車両価格 400万円まで   … 各 59,800円
//     車両価格 400万円を超える … 各 79,800円
// - 境界ちょうど（100万円・200万円・400万円）は下の帯（「〜まで」＝以下）。
// - エスクローを希望・選択した取引にだけかかる。エスクローを使わない取引は 0 円。
// - 売り手の分は売主への送金額（受取額）から差し引く。
// - 加盟店の出品（listing.dealer_id あり）の売り手側は、この表を使わない（下の sellerEscrowFee 参照。
//   加盟店固有の扱いは現行のまま変えない）。加盟店の車でも買い手側はこの表。
// - 加盟店・掲載店の問い合わせ課金（ops-core の台帳）とは別の料金で、ここでは扱わない。
//
// リリースキャンペーン（2026-12-21・本人決定）
// - エスクロー手数料だけ半額（名義変更代行・車庫証明代行は通常料金のまま）。
//     100万円まで各 9,900円／200万円まで各 19,900円／400万円まで各 29,900円／それ以上各 39,900円（境界は同じ）
// - 期間：2027年3月31日まで（日本時間で 2027-03-31 中は適用、2027-04-01 00:00 JST 以降は通常料金）。
// - 料金設定（app_settings.pricing の escrowFeeCampaign）で ON/OFF・終了日・金額を変えられる。日付で自動終了する。
// - 加盟店の出品の売り手側（DEALER_LISTING_SELLER_ESCROW_FEE）は対象外（現行の扱いのまま）。
//
// 取引ごとの金額は、エスクロー取引を作った時点で escrow_transactions.escrow_fee（買い手）／
// seller_fee（売り手）に記録し、あとから計算し直さない（合意・契約済みの取引は遡って変えない）。
// クライアント/サーバー両方から import できるよう、副作用なしのプレーンな定義のみ。

/** 価格帯 1 区分：車両価格が max 以下（max=null は上限なし）なら fee（円・税込・1者あたり）。 */
export interface EscrowFeeTier {
  max: number | null;
  fee: number;
}

/** キャンペーン（期間限定の金額）。endDate は日本時間の最終適用日（その日の 24:00 JST まで適用）。 */
export interface EscrowFeeCampaign {
  enabled: boolean;
  /** 'YYYY-MM-DD'（日本時間の最終日・この日を含む） */
  endDate: string;
  /** キャンペーン中の価格帯（区分の境界は通常と同じにする） */
  tiers: EscrowFeeTier[];
  /** 表示名（例「BUYMO Direct リリースキャンペーン」） */
  name: string;
}

export interface EscrowFeeRule {
  /** 通常料金の価格帯（max の昇順。最後は max=null） */
  tiers: EscrowFeeTier[];
  /** キャンペーン（なければ通常料金のみ） */
  campaign?: EscrowFeeCampaign | null;
}

export const ESCROW_FEE_TIERS_DEFAULTS: EscrowFeeTier[] = [
  { max: 1_000_000, fee: 19_800 },
  { max: 2_000_000, fee: 39_800 },
  { max: 4_000_000, fee: 59_800 },
  { max: null, fee: 79_800 },
];

export const ESCROW_FEE_CAMPAIGN_DEFAULTS: EscrowFeeCampaign = {
  enabled: true,
  endDate: '2027-03-31',
  tiers: [
    { max: 1_000_000, fee: 9_900 },
    { max: 2_000_000, fee: 19_900 },
    { max: 4_000_000, fee: 29_900 },
    { max: null, fee: 39_900 },
  ],
  name: 'BUYMO Direct リリースキャンペーン',
};

export const ESCROW_FEE_RULE_DEFAULTS: EscrowFeeRule = { tiers: ESCROW_FEE_TIERS_DEFAULTS, campaign: ESCROW_FEE_CAMPAIGN_DEFAULTS };

/** 'YYYY-MM-DD' として正しい日付か */
export function isValidYmd(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00+09:00`);
  return Number.isFinite(t) && new Date(t + 9 * 3600_000).toISOString().slice(0, 10) === v;
}

/** キャンペーンが終わる瞬間（終了日の翌日 00:00 JST）のエポックミリ秒。不正な日付は NaN。 */
export function campaignEndsAtMs(c: Pick<EscrowFeeCampaign, 'endDate'>): number {
  if (!isValidYmd(c.endDate)) return NaN;
  return Date.parse(`${c.endDate}T00:00:00+09:00`) + 24 * 3600_000;
}

/** その時点でキャンペーン金額を使うか（ON かつ 終了日の 24:00 JST より前）。 */
export function isEscrowFeeCampaignActive(rule: EscrowFeeRule = ESCROW_FEE_RULE_DEFAULTS, now: Date = new Date()): boolean {
  const c = rule.campaign;
  if (!c || !c.enabled || !c.tiers?.length) return false;
  const end = campaignEndsAtMs(c);
  return Number.isFinite(end) && now.getTime() < end;
}

/** 終了日の表示（例「2027年3月31日」） */
export function campaignEndLabel(c: Pick<EscrowFeeCampaign, 'endDate'> | null | undefined): string {
  if (!c || !isValidYmd(c.endDate)) return '';
  const [y, m, d] = c.endDate.split('-').map(Number);
  return `${y}年${m}月${d}日`;
}

/** 保存データから来たキャンペーン設定を検証（不正なら null）。価格帯の境界は通常と同じ数・同じ max であること。 */
export function normalizeEscrowFeeCampaign(v: unknown, regular: EscrowFeeTier[]): EscrowFeeCampaign | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const tiers = normalizeEscrowFeeTiers(o.tiers);
  if (!tiers || tiers.length !== regular.length || tiers.some((t, i) => t.max !== regular[i].max)) return null;
  if (!isValidYmd(o.endDate)) return null;
  return {
    enabled: o.enabled === true,
    endDate: o.endDate,
    tiers,
    name: typeof o.name === 'string' && o.name.trim() ? o.name.trim().slice(0, 60) : ESCROW_FEE_CAMPAIGN_DEFAULTS.name,
  };
}

/**
 * 保存データ等から来た価格帯を検証して返す。不正（空・max が昇順でない・最後が上限なしでない・
 * 手数料が負/非数）なら null（呼び出し側で既定値を使う）。
 */
export function normalizeEscrowFeeTiers(v: unknown): EscrowFeeTier[] | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  const out: EscrowFeeTier[] = [];
  let prev = 0;
  for (let i = 0; i < v.length; i++) {
    const t = v[i] as { max?: unknown; fee?: unknown } | null;
    if (!t || typeof t !== 'object') return null;
    const fee = t.fee;
    if (typeof fee !== 'number' || !Number.isFinite(fee) || fee < 0) return null;
    const last = i === v.length - 1;
    if (last) {
      if (t.max !== null) return null;
      out.push({ max: null, fee: Math.floor(fee) });
    } else {
      const max = t.max;
      if (typeof max !== 'number' || !Number.isFinite(max) || max <= prev) return null;
      prev = Math.floor(max);
      out.push({ max: prev, fee: Math.floor(fee) });
    }
  }
  return out;
}

/**
 * 1者あたり（買い手または個人の売り手）のエスクロー手数料（円・税込）。
 * - useEscrow が false（エスクロー未選択）なら 0 円。
 * - 車両価格（1円未満切り捨て）が区分の max「以下」ならその区分の手数料（境界ちょうどは下の帯）。
 */
function feeFromTiers(p: number, tiers: EscrowFeeTier[]): number {
  for (const t of tiers) {
    if (t.max === null || p <= t.max) return t.fee;
  }
  return tiers[tiers.length - 1].fee;
}

/** 通常料金（キャンペーンなし）の1者あたりの手数料。表示の「通常◯円」に使う。 */
export function regularEscrowFeePerParty(price: number, rule: EscrowFeeRule = ESCROW_FEE_RULE_DEFAULTS, useEscrow = true): number {
  if (!useEscrow) return 0;
  const p = Math.floor(Number(price));
  if (!Number.isFinite(p) || p <= 0) return 0;
  return feeFromTiers(p, rule.tiers.length ? rule.tiers : ESCROW_FEE_TIERS_DEFAULTS);
}

/**
 * 実際にいただく1者あたりの手数料（キャンペーン中はキャンペーン金額）。請求・控除・表示はすべてこれを使う。
 */
export function escrowFeePerParty(price: number, rule: EscrowFeeRule = ESCROW_FEE_RULE_DEFAULTS, useEscrow = true, now: Date = new Date()): number {
  if (!useEscrow) return 0;
  const p = Math.floor(Number(price));
  if (!Number.isFinite(p) || p <= 0) return 0;
  if (isEscrowFeeCampaignActive(rule, now)) return feeFromTiers(p, rule.campaign!.tiers);
  return feeFromTiers(p, rule.tiers.length ? rule.tiers : ESCROW_FEE_TIERS_DEFAULTS);
}

/** 買い手のエスクロー手数料（個人の出品・加盟店の出品とも同じ表。キャンペーンも同じく適用）。 */
export function buyerEscrowFee(price: number, rule: EscrowFeeRule = ESCROW_FEE_RULE_DEFAULTS, useEscrow = true, now: Date = new Date()): number {
  return escrowFeePerParty(price, rule, useEscrow, now);
}

/**
 * 加盟店の出品の売り手（加盟店）側のエスクロー手数料。現行実装（2026-12-18〜）のまま 0 円で変えない。
 * 加盟店の車が売れたときの成約報酬は lib/sale-commission.ts（加盟店の業販レート）で別に記録する。
 * 料金設定の directSaleFeeTiers（10,000／20,000／30,000／50,000円）も変更しない（ここでは使わない）。
 */
export const DEALER_LISTING_SELLER_ESCROW_FEE = 0;

/**
 * 売り手のエスクロー手数料（売主への送金額から差し引く）。
 * - 個人の出品：買い手と同額（同じ表）。
 * - 加盟店の出品（isDealerListing=true）：現行のまま（DEALER_LISTING_SELLER_ESCROW_FEE）。
 */
export function sellerEscrowFee(
  price: number,
  rule: EscrowFeeRule = ESCROW_FEE_RULE_DEFAULTS,
  useEscrow = true,
  isDealerListing = false,
  now: Date = new Date(),
): number {
  if (!useEscrow) return 0;
  if (isDealerListing) return DEALER_LISTING_SELLER_ESCROW_FEE;
  return escrowFeePerParty(price, rule, true, now);
}

/** 売り手の手取り（車両価格 − 売り手のエスクロー手数料）。 */
export function sellerNetAfterEscrow(price: number, rule: EscrowFeeRule = ESCROW_FEE_RULE_DEFAULTS, useEscrow = true, isDealerListing = false, now: Date = new Date()): number {
  const p = Math.max(0, Math.floor(Number(price) || 0));
  return Math.max(0, p - sellerEscrowFee(p, rule, useEscrow, isDealerListing, now));
}

const man = (yen: number) => `${(yen / 10_000).toLocaleString('ja-JP')}万円`;
const yen = (n: number) => `${Math.floor(n).toLocaleString('ja-JP')}円`;

/** 区分の表示名（例「100万円まで」「100万円超〜200万円まで」「400万円超」）。 */
export function escrowFeeTierRangeLabel(rule: EscrowFeeRule, index: number): string {
  const tiers = rule.tiers;
  const t = tiers[index];
  const prevMax = index > 0 ? tiers[index - 1].max : null;
  if (t.max === null) return prevMax ? `${man(prevMax)}超` : '全額';
  return prevMax ? `${man(prevMax)}超〜${man(t.max)}まで` : `${man(t.max)}まで`;
}

function tiersLabel(tiers: EscrowFeeTier[], regular?: EscrowFeeTier[]): string {
  const parts = tiers.map((t, i) => {
    const prev = i > 0 ? tiers[i - 1].max : null;
    const range = t.max === null ? (prev ? `${man(prev)}超` : '全額') : `${man(t.max)}まで`;
    const reg = regular?.[i];
    return reg && reg.fee !== t.fee ? `${range}各${yen(t.fee)}（通常${yen(reg.fee)}）` : `${range}各${yen(t.fee)}`;
  });
  return `車両価格${parts.join('／')}`;
}

/** 通常料金の説明（例「車両価格100万円まで各19,800円／200万円まで各39,800円／…」）。 */
export function escrowFeeRegularLabel(rule: EscrowFeeRule = ESCROW_FEE_RULE_DEFAULTS): string {
  return tiersLabel(rule.tiers);
}

/**
 * いま適用される金額の短い説明。キャンペーン中は
 * 「【キャンペーン・2027年3月31日まで】車両価格100万円まで各9,900円（通常19,800円）／…」。
 */
export function escrowFeeRuleLabel(rule: EscrowFeeRule = ESCROW_FEE_RULE_DEFAULTS, now: Date = new Date()): string {
  if (isEscrowFeeCampaignActive(rule, now)) {
    return `【${rule.campaign!.name}・${campaignEndLabel(rule.campaign)}まで】${tiersLabel(rule.campaign!.tiers, rule.tiers)}`;
  }
  return tiersLabel(rule.tiers);
}

/** キャンペーン中なら告知の一文、そうでなければ空文字。 */
export function escrowFeeCampaignNotice(rule: EscrowFeeRule = ESCROW_FEE_RULE_DEFAULTS, now: Date = new Date()): string {
  if (!isEscrowFeeCampaignActive(rule, now)) return '';
  return `${rule.campaign!.name}：エスクロー手数料が半額（${campaignEndLabel(rule.campaign)}まで）。名義変更代行・車庫証明代行は通常料金です。`;
}

/** 公開ページ・規約・契約で使う説明文（負担者・適用条件・税・境界を含む）。 */
export function escrowFeeRuleSentence(rule: EscrowFeeRule = ESCROW_FEE_RULE_DEFAULTS, now: Date = new Date()): string {
  return `エスクロー手数料は、エスクロー決済をご希望・ご選択いただいた取引にのみかかり、買い手と売り手の双方から同額（税込）をいただきます：${escrowFeeRuleLabel(rule, now)}（境界ちょうどの金額は下の区分）。売り手の分は売主への送金額から差し引きます。エスクローを利用しない取引は0円です。`;
}

/** 例示用（表示の例と境界値テストで同じ値を使う）。400万円超の例は 4,000,001 円以上の代表値。 */
export const ESCROW_FEE_EXAMPLES: number[] = [500_000, 1_000_000, 1_380_000, 2_000_000, 4_000_000, 5_000_000];
