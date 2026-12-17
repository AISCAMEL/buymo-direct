// 電子契約（自社方式：同意＋記録）の記録の形とハッシュ計算（法務確認前の案・本番未使用）。
// docs/legal/05-common.md「1. 電子契約の基盤」に対応。外部の電子契約サービスは未選定・未契約。
import { createHash } from 'node:crypto';

export type ContractKind = 'kaitori_sale' | 'direct_terms' | 'direct_sale' | 'listing_shop' | 'franchise';

export type ContractDocument = { kind: ContractKind; version: string; body: string };

export type ConsentRecord = {
  kind: ContractKind;
  version: string;
  /** 契約書面の SHA-256（改ざん検知用） */
  documentHash: string;
  accountId: string;
  /** 本人確認の結果（KYCの記録ID等） */
  identityRef: string | null;
  /** 個別に確認してもらった重要事項 */
  acknowledged: string[];
  agreedAtUtc: string;
  agreedAtJst: string;
  ip: string;
  userAgent: string;
  /** 同意記録そのもののハッシュ（記録の改ざん検知） */
  recordHash: string;
};

export const sha256 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

/** 改行・末尾の空白の違いでハッシュが変わらないようにそろえる */
export const normalizeBody = (s: string) => s.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').trim();

export function buildConsent(doc: ContractDocument, o: { accountId: string; identityRef: string | null; acknowledged: string[]; at: Date; ip: string; userAgent: string }): ConsentRecord {
  const jst = new Date(o.at.getTime() + 9 * 3600_000).toISOString().replace('Z', '+09:00');
  const base = {
    kind: doc.kind, version: doc.version, documentHash: sha256(normalizeBody(doc.body)),
    accountId: o.accountId, identityRef: o.identityRef, acknowledged: [...o.acknowledged].sort(),
    agreedAtUtc: o.at.toISOString(), agreedAtJst: jst, ip: o.ip, userAgent: o.userAgent,
  };
  return { ...base, recordHash: sha256(JSON.stringify(base)) };
}

/** 保存した書面・記録が改ざんされていないかの確認 */
export function verifyConsent(rec: ConsentRecord, doc: ContractDocument): { documentOk: boolean; recordOk: boolean } {
  const { recordHash, ...base } = rec;
  return { documentOk: rec.documentHash === sha256(normalizeBody(doc.body)) && rec.version === doc.version, recordOk: recordHash === sha256(JSON.stringify(base)) };
}

/** 契約の種類ごとの、個別に確認してもらう重要事項 */
export const REQUIRED_ACKS: Record<ContractKind, string[]> = {
  kaitori_sale: ['売買代金と内訳', '支払いは名義変更の確認後（手付金は上限あり）', 'キャンセル条件（契約後・引渡し前は事務手数料＋実費）', '申告と違う場合の扱い', '必要書類と期限'],
  direct_terms: ['BUYMOは売買の当事者ではないこと（BUYMOの販売を除く）', '代金の預かりと送金のタイミング', '受取確認と申立ての期限'],
  direct_sale: ['売主の区分', 'キャンセル・返金', '車両状態の相違の扱い', '名義変更・陸送の責任'],
  listing_shop: ['料金（別紙）', '問い合わせの判定と申立て期限', '未払い時の対応', '禁止事項'],
  franchise: ['費用（別紙）', '契約期間・更新・解約', '研修の修了が営業開始の条件', '終了後の措置'],
};

export function missingAcks(kind: ContractKind, acknowledged: string[]): string[] {
  return REQUIRED_ACKS[kind].filter((a) => !acknowledged.includes(a));
}
