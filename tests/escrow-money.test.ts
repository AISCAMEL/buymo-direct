import { test } from 'node:test';
import assert from 'node:assert/strict';
import { couponDiscountFor, escrowBuyerTotal, escrowSubtotal, splitInTwo } from '@/lib/escrow-total';
import { expectedCharge, matchStage, settleSquarePayment } from '@/lib/escrow-payment';
import { escrowIdFromNote, escrowNote, squareKey } from '@/lib/square';
import { isPendingPayment, isRealPaymentId } from '@/lib/escrow-service';
import { kycBlockMessage } from '@/lib/kyc-gate';
import { kycReference } from '@/lib/kyc-score';
import { analyzeMessage } from '@/lib/moderation';
import { escapeHtml } from '@/lib/ops-alert';

const ID = '11111111-1111-4111-8111-111111111111';
const base = {
  id: ID, status: 'initiated', amount: 500000, escrow_fee: 10000, title_fee: 20000, options_total: 5000, installment_fee: 0, loan_fee: 0,
  coupon_discount: 1000, installment_count: 1, square_payment_id: 'ord1', square_payment_id_2: null, installment_1_paid: false, installment_2_paid: false,
};

/** 1行だけの escrow_transactions をまねる */
function db(row: Record<string, unknown>) {
  const q = (patch: Record<string, unknown> | null) => {
    const conds: ((r: Record<string, unknown>) => boolean)[] = [];
    const self = {
      select: () => self, limit: () => self,
      eq: (k: string, v: unknown) => { conds.push((r) => r[k] === v); return self; },
      in: (k: string, v: unknown[]) => { conds.push((r) => v.includes(r[k])); return self; },
      maybeSingle: async () => {
        if (!conds.every((c) => c(row))) return { data: null, error: null };
        if (patch) Object.assign(row, patch);
        return { data: { ...row }, error: null };
      },
    };
    return self;
  };
  return { from: () => ({ select: () => q(null), update: (p: Record<string, unknown>) => q(p) }) };
}

test('お支払い合計：車両・手数料・名義変更・オプションを足し、割引を引く', () => {
  assert.equal(escrowSubtotal(base), 535000);
  assert.equal(escrowBuyerTotal(base), 534000);
  assert.equal(escrowBuyerTotal({ amount: 100, coupon_discount: 500 }), 0);
  assert.deepEqual(splitInTwo(101), [51, 50]);
});

test('クーポン：割合・定額・対象金額・上限', () => {
  assert.equal(couponDiscountFor({ type: 'fixed', value: 3000, min_amount: 0 }, 10000), 3000);
  assert.equal(couponDiscountFor({ type: 'percent', value: 5, min_amount: 0 }, 10000), 500);
  assert.equal(couponDiscountFor({ type: 'fixed', value: 3000, min_amount: 20000 }, 10000), 0);
  assert.equal(couponDiscountFor({ type: 'fixed', value: 99999, min_amount: 0 }, 10000), 10000);
});

test('カード入金：全額で保全へ進み、再送しても1回だけ', async () => {
  const row = { ...base };
  assert.equal((await settleSquarePayment(db(row), { orderId: 'ord1', amount: 534000 })).kind, 'held');
  assert.equal(row.status, 'funds_held');
  assert.equal((await settleSquarePayment(db(row), { orderId: 'ord1', amount: 534000 })).kind, 'already');
});

test('カード入金：金額違い・キャンセル済みへの入金は自動で進めず運営に回す', async () => {
  const row = { ...base };
  assert.equal((await settleSquarePayment(db(row), { orderId: 'ord1', amount: 1 })).kind, 'problem');
  assert.equal(row.status, 'initiated');
  assert.equal((await settleSquarePayment(db({ ...base, status: 'cancelled' }), { orderId: 'ord1', amount: 534000 })).kind, 'problem');
  assert.equal((await settleSquarePayment(db({ ...base }), { orderId: 'other', amount: 534000 })).kind, 'none');
});

test('2回払い：1回目で途中、2回目で保全へ。番号の保存前に届いてもメモから照合する', async () => {
  const row = { ...base, installment_count: 2, square_payment_id: null as string | null };
  assert.equal(expectedCharge(row, 1), 267000);
  assert.equal((await settleSquarePayment(db(row), { orderId: 'a', amount: 267000, escrowId: ID })).kind, 'partial');
  assert.equal(row.square_payment_id, 'a');
  assert.equal(matchStage(row, { orderId: 'b', escrowId: ID }), 2);
  assert.equal((await settleSquarePayment(db(row), { orderId: 'b', amount: 267000, escrowId: ID })).kind, 'held');
});

test('Square に渡すキーは45文字以内・同じ内容なら同じ・違えば違う', () => {
  const k = squareKey('refund', `cancel-${ID}`, 'pay_xxxxxxxxxxxxxxxxxxxxxxxx');
  assert.ok(k.length <= 45);
  assert.equal(k, squareKey('refund', `cancel-${ID}`, 'pay_xxxxxxxxxxxxxxxxxxxxxxxx'));
  assert.notEqual(k, squareKey('refund', `cancel-${ID}`, 'pay_y'));
  assert.equal(escrowIdFromNote(escrowNote(ID)), ID);
  assert.equal(escrowIdFromNote('ほかの決済'), null);
});

test('決済番号：処理中の仮番号は一定時間で切れ、返金の対象にしない', () => {
  assert.equal(isPendingPayment(`pending:${Date.now()}`), true);
  assert.equal(isPendingPayment(`pending:${Date.now() - 10 * 60_000}`), false);
  assert.equal(isRealPaymentId('pending:1'), false);
  assert.equal(isRealPaymentId('demo-1'), false);
  assert.equal(isRealPaymentId('ord1'), true);
});

test('本人確認：相手の状態の中身は伝えない・参考情報に合否を出さない', () => {
  assert.equal(kycBlockMessage('other', 'rejected'), kycBlockMessage('other', 'unverified'));
  assert.match(kycBlockMessage('self', 'pending'), /審査中/);
  const items = kycReference({ hasSelfie: false, phoneVerified: true, accountAgeDays: 1, completedDeals: 0, reports: 0, severeFlags: 0 });
  assert.equal(items.find((i) => i.label === '自撮り')?.caution, true);
  assert.ok(!items.some((i) => /承認|却下/.test(i.value)));
});

test('やりとりの監視：詐欺の支払い誘導は重大、ふつうの相談は検知しない', () => {
  for (const t of [
    '先に振り込んでください', 'アマゾンギフトカードで払ってください', '私の口座に送金してもらえますか',
    'PayPayで直接送ってもらえますか', '認証コードを教えてください', '前金を入金して',
  ]) assert.equal(analyzeMessage(t).level, 3, t);
  assert.equal(analyzeMessage('普通 1234567 です').level, 2);
  assert.ok(!analyzeMessage('口座番号 1234567').masked.includes('1234567'));
  for (const t of [
    '走行距離は何キロですか？', '入金はいつまでにすればいいですか', '車検はいつまでですか。値下げは可能でしょうか',
    'ナビの暗証番号はありますか', 'エスクローの入金を確認しました', '土曜日の10時に見学したいです', '価格は1234567円です',
  ]) assert.equal(analyzeMessage(t).level, 0, t);
});

test('メールに入れる文字は無害化する', () => {
  assert.equal(escapeHtml('<a href="x">\'&'), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
});
