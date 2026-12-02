// 加盟店サポート（査定ジャッジ・立て替え申請）の表示用定義。クライアント/サーバー両用。

export type SupportKind = 'judge' | 'advance';
export type SupportStatus = 'pending' | 'ok' | 'adjusted' | 'declined' | 'approved' | 'rejected' | 'withdrawn';

export type SupportRequest = {
  id: string;
  req_no: number;
  dealer_id: string;
  kind: SupportKind;
  status: SupportStatus;
  car_name: string;
  maker: string | null;
  model_year: number | null;
  mileage: number | null;
  customer_price: number | null;
  self_price: number | null;
  requested_amount: number | null;
  sale_route: string | null;
  expected_sale: number | null;
  attachment_url: string | null;
  note: string | null;
  hq_amount: number | null;
  hq_comment: string | null;
  decided_at: string | null;
  created_at: string;
  dealers?: { name?: string | null } | null;
};

export const KIND_LABEL: Record<SupportKind, string> = {
  judge: '査定ジャッジ',
  advance: '立て替え申請',
};

export const STATUS_LABEL: Record<SupportStatus, string> = {
  pending: '本部で確認中',
  ok: 'OK（この金額で買取可）',
  adjusted: '金額を修正',
  declined: '見送り',
  approved: '立て替え承認',
  rejected: '立て替え不可',
  withdrawn: '取り下げ',
};

export const STATUS_CLS: Record<SupportStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  ok: 'bg-emerald-100 text-emerald-700',
  adjusted: 'bg-sky-100 text-sky-700',
  declined: 'bg-slate-200 text-slate-600',
  approved: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-slate-200 text-slate-600',
  withdrawn: 'bg-slate-100 text-slate-500',
};

export const ROUTE_LABEL: Record<string, string> = {
  auction: '業者オークション（本部が出品代行）',
  direct: 'BUYMOダイレクト',
};

/** 本部の判断として選べる結果 */
export const DECISIONS: Record<SupportKind, SupportStatus[]> = {
  judge: ['ok', 'adjusted', 'declined'],
  advance: ['approved', 'rejected'],
};

export function isDecision(kind: SupportKind, status: string): status is SupportStatus {
  return (DECISIONS[kind] as string[]).includes(status);
}

/** 見込みの粗利（売り先の見込み − 買取額）。どちらか不明なら null */
export function expectedProfit(r: Pick<SupportRequest, 'expected_sale' | 'self_price' | 'hq_amount'>): number | null {
  const buy = r.hq_amount ?? r.self_price;
  if (r.expected_sale == null || buy == null) return null;
  return r.expected_sale - buy;
}

/** DBにテーブルがまだ無い（SQL未実行）ときのエラーかどうか */
export function isMissingTable(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === '42P01' || err.code === 'PGRST205' || /does not exist|Could not find the table/i.test(err.message ?? '');
}
