// エスクロー入金（Square）の確定処理。1回払い／2回払いの両対応。
// 決済番号で取引を探し、金額が合うときだけ入金済みにする。
// 更新はすべて「まだその状態でない行だけ」に絞るので、Webhook が何度届いても二重に処理しない。
import { escrowBuyerTotal, splitInTwo, type EscrowAmounts } from '@/lib/escrow-total';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DB = any;

export type SquarePaid = { orderId?: string | null; paymentId?: string | null; amount?: number | null; escrowId?: string | null };

export type SettleResult =
  | { kind: 'none' }                                   // この決済に当たる取引がない
  | { kind: 'already'; escrowId: string }              // 処理済み（再送）
  | { kind: 'partial'; escrowId: string }              // 2回払いの片方が入った
  | { kind: 'held'; escrowId: string }                 // 全額そろい、保全に進んだ
  | { kind: 'problem'; escrowId: string; reason: string }; // 運営の確認が必要

type Tx = EscrowAmounts & {
  id: string; status: string; installment_count?: number | null;
  square_payment_id: string | null; square_payment_id_2: string | null;
  installment_1_paid: boolean; installment_2_paid: boolean;
};

const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`;

/** 入金済みにしてよい回（1 か 2）を決める。決められないときは null。 */
export function matchStage(tx: Tx, p: SquarePaid): 1 | 2 | null {
  const ids = [p.orderId, p.paymentId].filter(Boolean) as string[];
  if (tx.square_payment_id && ids.includes(tx.square_payment_id)) return 1;
  if (tx.square_payment_id_2 && ids.includes(tx.square_payment_id_2)) return 2;
  // 番号の保存より先に Webhook が届いた場合（取引IDは決済のメモから分かる）
  if (p.escrowId && p.escrowId === tx.id) return tx.installment_count === 2 && tx.installment_1_paid ? 2 : 1;
  return null;
}

export function expectedCharge(tx: Tx, stage: 1 | 2): number {
  const total = escrowBuyerTotal(tx);
  return tx.installment_count === 2 ? splitInTwo(total)[stage - 1] : total;
}

export async function settleSquarePayment(supabase: DB, p: SquarePaid): Promise<SettleResult> {
  const ids = [p.orderId, p.paymentId].filter(Boolean) as string[];
  let tx: Tx | null = null;
  for (const col of ['square_payment_id', 'square_payment_id_2']) {
    if (tx || !ids.length) break;
    const { data, error } = await supabase.from('escrow_transactions').select('*').in(col, ids).limit(1).maybeSingle();
    if (error) throw new Error(error.message);
    tx = data as Tx | null;
  }
  const byId = !!tx;
  if (!tx && p.escrowId) {
    const { data, error } = await supabase.from('escrow_transactions').select('*').eq('id', p.escrowId).maybeSingle();
    if (error) throw new Error(error.message);
    tx = data as Tx | null;
  }
  if (!tx) return { kind: 'none' };
  const escrowId = tx.id;
  const stage = matchStage(tx, p) as 1 | 2;
  const paidCol = stage === 1 ? 'installment_1_paid' : 'installment_2_paid';
  const idCol = stage === 1 ? 'square_payment_id' : 'square_payment_id_2';

  if (byId && tx[paidCol] && tx.status !== 'initiated') return { kind: 'already', escrowId };
  if (tx.status !== 'initiated') {
    // 直接入力のカード決済は、画面側で先に確定していることがある
    if (byId && tx.status !== 'cancelled') return { kind: 'already', escrowId };
    return {
      kind: 'problem', escrowId,
      reason: tx.status === 'cancelled' ? 'キャンセル済みの取引に入金がありました。返金を確認してください。' : '入金済みの取引に、別の決済が届きました。二重払いを確認してください。',
    };
  }
  if (!byId && tx[paidCol]) return { kind: 'problem', escrowId, reason: '入金済みの回に、別の決済が届きました。二重払いを確認してください。' };
  const expected = expectedCharge(tx, stage);
  if (typeof p.amount === 'number' && p.amount !== expected) {
    return { kind: 'problem', escrowId, reason: `入金額が合いません（請求 ${yen(expected)}・入金 ${yen(p.amount)}）。確認して手動で処理してください。` };
  }

  const paidId = byId ? tx[idCol] : (p.orderId ?? p.paymentId);
  const { data: marked, error: markErr } = await supabase.from('escrow_transactions')
    .update({ [paidCol]: true, [idCol]: paidId, payment_method: 'credit' })
    .eq('id', escrowId).eq('status', 'initiated').eq(paidCol, false).select('*').maybeSingle();
  if (markErr) throw new Error(markErr.message);

  const { data: now } = marked ? { data: marked } : await supabase.from('escrow_transactions').select('*').eq('id', escrowId).maybeSingle();
  const complete = now?.installment_count === 2 ? now.installment_1_paid && now.installment_2_paid : now?.installment_1_paid;
  if (!complete) return marked ? { kind: 'partial', escrowId } : { kind: 'already', escrowId };

  const { data: held, error: heldErr } = await supabase.from('escrow_transactions')
    .update({ status: 'funds_held' }).eq('id', escrowId).eq('status', 'initiated').select('id').maybeSingle();
  if (heldErr) throw new Error(heldErr.message);
  return held ? { kind: 'held', escrowId } : { kind: 'already', escrowId };
}
