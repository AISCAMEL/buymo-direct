import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createPaymentLink, isSquareConfigured } from '@/lib/square';
import { createServiceClient } from '@/lib/supabase/service';
import { escrowSubtotal } from '@/lib/escrow-total';
import { expectedCharge } from '@/lib/escrow-payment';
import { isPendingPayment, recalcEscrow } from '@/lib/escrow-service';
import { dealKycBlock } from '@/lib/kyc-gate';
import { escrowContractGate } from '@/lib/contracts/service';
import { isCardAllowed, CARD_MAX_YEN } from '@/lib/constants';

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { escrow_id?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { escrow_id } = body;
  if (!escrow_id) {
    return NextResponse.json({ error: 'escrow_id is required' }, { status: 400 });
  }

  // select('*') で取得（一部の任意カラムが未定義でもクエリ全体が失敗しないように）。
  const svc = createServiceClient();
  let { data: txRow, error: txErr } = await svc
    .from('escrow_transactions')
    .select('*')
    .eq('id', escrow_id)
    .maybeSingle();

  if (txErr) {
    return NextResponse.json({ error: '取引情報の取得に失敗しました' }, { status: 500 });
  }
  if (!txRow) {
    return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
  }
  let tx = txRow;
  if (tx.buyer_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  if (tx.status !== 'initiated') {
    return NextResponse.json({ error: 'この取引はすでに入金済みです' }, { status: 400 });
  }

  if (tx.transfer_reported_at) {
    return NextResponse.json({ error: 'お支払いの申告を受け付けています。運営の確認をお待ちください。' }, { status: 400 });
  }
  if (tx.payment_method !== 'credit') {
    return NextResponse.json({ error: '先に「お支払い方法」でクレジットカードをお選びください。' }, { status: 400 });
  }
  if (isPendingPayment(tx.square_payment_id)) {
    return NextResponse.json({ error: 'お支払いの処理中です。少し待ってから画面を更新してください。' }, { status: 409 });
  }

  // 購入前の重要事項同意（書面確認）が記録されているか。未同意・確認できないときは進めない。
  const { data: consent, error: consentErr } = await svc
    .from('escrow_events').select('id').eq('escrow_id', escrow_id).eq('type', 'buyer_consent').limit(1).maybeSingle();
  if (consentErr) return NextResponse.json({ error: '同意の記録を確認できませんでした。時間をおいてお試しください。' }, { status: 500 });
  if (!consent) {
    return NextResponse.json({ error: '購入前の重要事項への同意が必要です。取引ページでご確認ください。' }, { status: 400 });
  }

  // 本人確認（2回払いの途中は止めない）
  if (!tx.installment_1_paid) {
    const block = await dealKycBlock(svc, { buyerId: tx.buyer_id, sellerId: tx.seller_id, listingId: tx.listing_id, viewerId: user.id });
    if (block) return NextResponse.json({ error: block.message }, { status: 403 });
    // 古い金額で請求しないよう、手数料と割引を今の内容で計算し直す（1回目の入金後は変えない）
    const re = await recalcEscrow(svc, escrow_id);
    if (re.error) return NextResponse.json({ error: re.error }, { status: 409 });
    ({ data: txRow, error: txErr } = await svc.from('escrow_transactions').select('*').eq('id', escrow_id).maybeSingle());
    if (txErr || !txRow) return NextResponse.json({ error: '取引情報の取得に失敗しました' }, { status: 500 });
    // 売買契約書（電子契約）が完了しているか
    const contract = await escrowContractGate(escrow_id, svc);
    if (contract.active && !contract.ok) return NextResponse.json({ error: contract.message }, { status: 403 });
    tx = txRow;
  }

  // 高額取引はカード不可（Square の高率手数料を避け、銀行振込へ誘導）
  if (!isCardAllowed(escrowSubtotal(tx))) {
    return NextResponse.json(
      { error: `${(CARD_MAX_YEN / 10000).toLocaleString()}万円を超えるお取引はカード決済をご利用いただけません。銀行振込でのお支払いをお選びください。` },
      { status: 400 }
    );
  }

  // 2回払い：未払いの回の金額と、保存先の番号の列を決める
  const isInstallment = (tx.installment_count ?? 1) === 2;
  if (tx.installment_1_paid && (!isInstallment || tx.installment_2_paid)) {
    return NextResponse.json({ error: 'すでに全額入金済みです' }, { status: 400 });
  }
  const stage: 1 | 2 = isInstallment && tx.installment_1_paid ? 2 : 1;
  const chargeAmount = expectedCharge(tx, stage);
  const storeColumn = stage === 1 ? 'square_payment_id' : 'square_payment_id_2';
  const installmentNote = isInstallment ? `（2回払い ${stage}/2）` : '';

  let url: string;
  // 決済完了 Webhook と突き合わせる識別子（Square の order_id、デモ時はダミーID）
  let matchId: string;

  if (!isSquareConfigured()) {
    // 本番で決済未設定ならデモURLを返さず拒否（デモ合格の無効化）
    if (process.env.NODE_ENV === 'production') {
      return NextResponse.json({ error: '決済サービスが未設定です。運営までお問い合わせください。' }, { status: 503 });
    }
    // 開発時のみモック URL
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? '';
    url = `${siteUrl}/escrow/${escrow_id}?demo=payment`;
    matchId = `demo-${Date.now()}`;
  } else {
    const { data: listing } = await supabase
      .from('listings')
      .select('title')
      .eq('id', tx.listing_id)
      .maybeSingle();

    const listingTitle = (listing as { title?: string } | null)?.title ?? '車両代金';
    const description = `BUYMO ダイレクト - ${listingTitle}${installmentNote}`;

    try {
      const result = await createPaymentLink(chargeAmount, escrow_id, description, stage);
      url = result.url;
      // Webhook では payment.order_id と突き合わせるため Order ID を保存する
      matchId = result.squareOrderId;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '決済リンクの生成に失敗しました';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  }

  // 決済完了 Webhook で突き合わせる識別子（Square Order ID）を保存
  // 2回払いは未払いの回に対応するカラムへ保存する
  const { data: stored, error: storeErr } = await svc
    .from('escrow_transactions')
    .update({ [storeColumn]: matchId })
    .eq('id', escrow_id)
    .eq('status', 'initiated')
    .select('id')
    .maybeSingle();
  if (storeErr || !stored) {
    return NextResponse.json({ error: '決済の準備に失敗しました。画面を更新してお試しください。' }, { status: 409 });
  }

  return NextResponse.json({ url });
}
