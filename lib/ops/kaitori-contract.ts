// BUYMO買取の契約ルール（法務最終確認前の案）。docs/legal/01-kaitori.md と同じ内容をコードにしたもの。
// 本番の画面・DBからはまだ使っていない（Preview のモック画面と、テストだけが使う）。
// 「確定」は社内決定済み、「未確定」は判断待ちの仮置き値。

export type Decision = 'decided' | 'tentative';
export type Valued<T> = { value: T; status: Decision; note?: string };

/** キャンセル条件【確定 2026-12-17】 */
export const KAITORI_CANCEL = {
  decidedAt: '2026-12-17',
  adminFee: { value: 20_000, status: 'decided', note: '契約後・引渡し前のお客様都合キャンセル' } as Valued<number>,
};

/** 段階（入金の前提がそろう順） */
export const KAITORI_STAGES = [
  { key: 'applied', label: '査定申込' },
  { key: 'quoted', label: '査定額のご提示' },
  { key: 'contracted', label: '契約（電子契約）' },
  { key: 'docs_verified', label: '必要書類の確認' },
  { key: 'picked_up', label: '引取・車両到着' },
  { key: 'inspected', label: '現車確認' },
  { key: 'title_transferred', label: '名義変更の完了' },
  { key: 'paid', label: '最終入金' },
  { key: 'closed', label: '完了' },
] as const;
export type KaitoriStage = (typeof KAITORI_STAGES)[number]['key'];
export const stageIndex = (s: KaitoriStage) => KAITORI_STAGES.findIndex((x) => x.key === s);

export type CancelResult =
  | { allowed: true; fee: number; adminFee: number; actualCosts: number; label: string }
  | { allowed: false; consult: true; label: string };

/** お客様都合キャンセルの費用。actualCosts は領収書等で示せる発生済み実費。 */
export function customerCancel(stage: KaitoriStage, actualCosts = 0): CancelResult {
  const i = stageIndex(stage);
  if (i < stageIndex('contracted')) return { allowed: true, fee: 0, adminFee: 0, actualCosts: 0, label: '契約前のため無料' };
  if (i < stageIndex('picked_up')) {
    const fee = KAITORI_CANCEL.adminFee.value + Math.max(0, Math.round(actualCosts));
    return { allowed: true, fee, adminFee: KAITORI_CANCEL.adminFee.value, actualCosts: Math.max(0, Math.round(actualCosts)), label: '契約後・引渡し前：事務手数料＋発生済み実費' };
  }
  return { allowed: false, consult: true, label: '引渡し後・支払い後・名義変更開始後のため原則不可（個別相談）' };
}

/** 手付金の上限【確定 2026-12-17：売買代金の半分（50%）】。上限であって標準額ではない。 */
export const DEPOSIT_CAP_RATE: Valued<number> = { value: 0.5, status: 'decided', note: '2026-12-17確定。あくまで上限で、通常はこれより低く抑える' };

/** 手付金の運用方針（契約書・運用フロー・計算画面で同じ文言を使う） */
export const DEPOSIT_POLICY = {
  cap: '手付金は売買代金の半分（50%）が上限です。',
  usual: '通常は上限より低く抑え、お客様が必要とする額のうち必要最小限で合意します。',
  checks: '残債・所有権留保・書類の不足があるときは、解消の見込みが立つまで手付金を出さない、または額を小さくします。',
} as const;
export const depositCap = (price: number) => Math.floor(Math.max(0, price) * DEPOSIT_CAP_RATE.value);

export function checkDeposit(price: number, deposit: number): { ok: boolean; cap: number; reason?: string } {
  const cap = depositCap(price);
  if (deposit < 0) return { ok: false, cap, reason: '手付金は0円以上' };
  if (deposit > cap) return { ok: false, cap, reason: `手付金は売買代金の半分（${cap.toLocaleString()}円）まで` };
  if (deposit > 0 && deposit === cap) return { ok: true, cap, reason: '上限いっぱいです。通常は上限より低く抑えます（必要な理由を記録）' };
  return { ok: true, cap };
}

/** 入金の前提（すべてそろうと最終入金）。手付金は書類確認の後に限る。 */
export function paymentGate(stage: KaitoriStage): { depositPayable: boolean; finalPayable: boolean; waitingFor: string | null } {
  const i = stageIndex(stage);
  return {
    depositPayable: i >= stageIndex('docs_verified') && i < stageIndex('paid'),
    finalPayable: i >= stageIndex('title_transferred') && i < stageIndex('paid'),
    waitingFor:
      i < stageIndex('contracted') ? '契約の成立' :
      i < stageIndex('docs_verified') ? '必要書類の確認' :
      i < stageIndex('inspected') ? '車両の到着・現車確認' :
      i < stageIndex('title_transferred') ? '名義変更の完了' :
      null,
  };
}

/** 最終入金の期限（名義変更完了の確認から N 営業日）【未確定】 */
export const FINAL_PAYMENT_BUSINESS_DAYS: Valued<number> = { value: 3, status: 'tentative' };

/** 営業日を足す（土日を除く。祝日は未対応＝仮） */
export function addBusinessDays(from: Date, days: number): Date {
  const d = new Date(from);
  let left = days;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    const w = d.getDay();
    if (w !== 0 && w !== 6) left--;
  }
  return d;
}

// ── 申告相違 ─────────────────────────────────────────────
export type DiscrepancyKey =
  | 'scratch' | 'accessory' | 'mileage_small'
  | 'repair_history' | 'accident' | 'flood' | 'meter_tamper' | 'loan_balance' | 'ownership_retained'
  | 'seizure' | 'mileage_large' | 'vin_mismatch' | 'engine_trans' | 'docs_defect';

export const DISCREPANCIES: Record<DiscrepancyKey, { label: string; level: 'minor' | 'major' }> = {
  scratch: { label: '小キズ・へこみの見落とし', level: 'minor' },
  accessory: { label: '付属品（取説・スペアキー）の欠品', level: 'minor' },
  mileage_small: { label: '走行距離の小さな差', level: 'minor' },
  repair_history: { label: '修復歴の未申告', level: 'major' },
  accident: { label: '事故歴の未申告', level: 'major' },
  flood: { label: '水没・冠水歴', level: 'major' },
  meter_tamper: { label: 'メーター改ざん', level: 'major' },
  loan_balance: { label: 'ローン残債の未申告', level: 'major' },
  ownership_retained: { label: '所有権留保の未申告', level: 'major' },
  seizure: { label: '差押え・登録の制限', level: 'major' },
  mileage_large: { label: '走行距離の大きな差', level: 'major' },
  vin_mismatch: { label: '車台番号の相違', level: 'major' },
  engine_trans: { label: 'エンジン・ミッションの重大な不具合', level: 'major' },
  docs_defect: { label: '名義変更できない書類不備', level: 'major' },
};

/** 走行距離の差の境目【未確定】 */
export const MILEAGE_MINOR_LIMIT_KM: Valued<number> = { value: 1_000, status: 'tentative' };

export type DiscrepancyOutcome = {
  level: 'none' | 'minor' | 'major' | 'fraud';
  actions: string[];
  canClaimDamages: boolean;
};

/** 相違の扱い。intentional は「故意・虚偽の申告」と判断した場合。 */
export function classifyDiscrepancy(keys: DiscrepancyKey[], intentional = false): DiscrepancyOutcome {
  if (keys.length === 0) return { level: 'none', actions: ['そのまま名義変更へ'], canClaimDamages: false };
  const major = keys.some((k) => DISCREPANCIES[k].level === 'major');
  if (intentional) return { level: 'fraud', actions: ['契約解除', '返車', '実費の請求', '損害賠償の請求', '必要に応じて警察に相談'], canClaimDamages: true };
  if (major) return { level: 'major', actions: ['契約解除・返車（実費はお客様負担）', 'またはお客様の同意で価格調整して続行'], canClaimDamages: false };
  return { level: 'minor', actions: ['根拠を示して価格調整を提案', '同意→続行／不同意→解除'], canClaimDamages: false };
}

/** 相違を主張できる期間（到着から）【未確定】 */
export const CLAIM_WINDOW = {
  normalBusinessDays: { value: 3, status: 'tentative' } as Valued<number>,
  hiddenMajorMonths: { value: 3, status: 'tentative', note: '故意・メーター改ざん・水没・車台番号改ざん等' } as Valued<number>,
};

export function canClaim(arrivedAt: Date, now: Date, kind: 'normal' | 'hidden_major'): boolean {
  if (kind === 'normal') return now <= addBusinessDays(arrivedAt, CLAIM_WINDOW.normalBusinessDays.value);
  const limit = new Date(arrivedAt);
  limit.setMonth(limit.getMonth() + CLAIM_WINDOW.hiddenMajorMonths.value);
  return now <= limit;
}

// ── 精算 ───────────────────────────────────────────────
export type Settlement = { payToCustomer: number; customerOwes: number; lines: { label: string; amount: number }[] };

/**
 * 精算。price=当初の売買代金、adjustment=価格調整（減額はマイナス）、deposit=支払済み手付金、
 * loanPayoff=BUYMOが代わりに返す残債、cancelled=解除した場合（手付金は返還、費用は相殺）。
 */
export function settle(o: { price: number; deposit?: number; adjustment?: number; loanPayoff?: number; cancelled?: boolean; customerCosts?: number }): Settlement {
  const deposit = o.deposit ?? 0;
  const lines: { label: string; amount: number }[] = [];
  if (o.cancelled) {
    const owe = deposit + (o.customerCosts ?? 0);
    lines.push({ label: '受領済み手付金の返還', amount: deposit });
    if (o.customerCosts) lines.push({ label: '事務手数料・実費等', amount: o.customerCosts });
    return { payToCustomer: 0, customerOwes: owe, lines };
  }
  const price = o.price + (o.adjustment ?? 0);
  lines.push({ label: '売買代金', amount: o.price });
  if (o.adjustment) lines.push({ label: '価格調整', amount: o.adjustment });
  if (o.loanPayoff) lines.push({ label: 'ローン残債の返済（BUYMOが代わりに支払い）', amount: -o.loanPayoff });
  if (deposit) lines.push({ label: '支払済み手付金', amount: -deposit });
  const net = price - (o.loanPayoff ?? 0) - deposit;
  return net >= 0 ? { payToCustomer: net, customerOwes: 0, lines } : { payToCustomer: 0, customerOwes: -net, lines };
}

// ── 現車確認チェックリスト ─────────────────────────────────
export const ARRIVAL_CHECKLIST = [
  { key: 'overview', label: '到着時の全景（4方向＋斜め）', evidence: '写真8枚' },
  { key: 'vin', label: '車台番号の刻印と車検証の照合', evidence: '刻印の写真＋照合結果' },
  { key: 'meter', label: 'メーター（走行距離）', evidence: '写真＋数値' },
  { key: 'warning', label: '警告灯（エンジン・ABS・エアバッグ等）', evidence: '点灯の有無＋写真' },
  { key: 'exterior', label: '外装（キズ・へこみ・すき間・色違い）', evidence: '写真＋位置' },
  { key: 'interior', label: '内装（シート・天井・におい・装備の作動）', evidence: '写真' },
  { key: 'engine', label: 'エンジンルーム（漏れ・異音・修理跡）', evidence: '写真＋始動の動画' },
  { key: 'under', label: '下回り（錆・漏れ・骨格の損傷）', evidence: '写真' },
  { key: 'flood', label: '水没・冠水の痕（シートレール・ベルト奥・泥・カビ臭）', evidence: '写真' },
  { key: 'drive', label: '自走・変速', evidence: '結果' },
  { key: 'accessories', label: '鍵の本数・取扱説明書・整備記録簿', evidence: '数・有無' },
  { key: 'documents', label: '書類照合（名義・住所・印影）', evidence: '書類ごと' },
] as const;

// ── 必要書類 ───────────────────────────────────────────
export type DocInput = { vehicle: 'regular' | 'kei'; owner: 'individual' | 'corporate'; addressChanged?: boolean; ownershipRetained?: boolean };
export type RequiredDoc = { key: string; label: string; note?: string };

export function requiredDocs(i: DocInput): RequiredDoc[] {
  const d: RequiredDoc[] = [
    { key: 'shaken', label: '自動車検査証（車検証）' },
    { key: 'jibaiseki', label: '自賠責保険証明書' },
    { key: 'recycle', label: 'リサイクル券（預託証明書）' },
    { key: 'tax', label: '自動車税（種別割）の納税状況', note: '電子確認できる場合は不要' },
    { key: 'id', label: '本人確認書類', note: '古物営業法の相手方確認' },
    { key: 'bank', label: '振込先口座（ご本人名義）' },
  ];
  if (i.vehicle === 'regular') {
    d.push(
      { key: 'inkan', label: i.owner === 'corporate' ? '法人の印鑑証明書' : '印鑑登録証明書', note: '発行後3か月以内が目安' },
      { key: 'joto', label: '譲渡証明書（実印を押印）', note: 'BUYMOが用紙を送付' },
      { key: 'ininjo', label: '委任状（実印を押印）', note: 'BUYMOが用紙を送付' },
    );
  } else {
    d.push({ key: 'irai', label: '申請依頼書', note: 'BUYMOが用紙を送付' });
  }
  if (i.addressChanged) d.push({ key: 'juminhyo', label: '住民票（車検証と住所が違う場合）', note: '複数回の転居は戸籍の附票等' });
  if (i.ownershipRetained) d.push({ key: 'release', label: '所有権解除書類', note: 'BUYMOがローン会社・販売店に依頼' });
  return d;
}
