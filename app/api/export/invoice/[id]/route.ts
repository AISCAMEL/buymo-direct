import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { escrowBuyerTotal } from '@/lib/escrow-total';
import { escapeHtml } from '@/lib/ops-alert';
import { OPERATOR } from '@/lib/operator';

export const dynamic = 'force-dynamic';

type Params = Promise<{ id: string }>;

/** GET /api/export/invoice/[id] — エスクロー取引の領収書 HTML を返す。 */
export async function GET(_req: Request, { params }: { params: Params }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data: tx } = await supabase
    .from('escrow_transactions')
    .select(
      '*, listings(title, maker, model, year), buyer:profiles!escrow_transactions_buyer_id_fkey(display_name), seller:profiles!escrow_transactions_seller_id_fkey(display_name)',
    )
    .eq('id', id)
    .maybeSingle();

  if (!tx) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (tx.buyer_id !== user.id && tx.seller_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const listing = (tx as any).listings ?? {};
  const buyer = (tx as any).buyer ?? {};
  const seller = (tx as any).seller ?? {};
  const couponDiscount = (tx as any).coupon_discount ?? 0;
  // 売主負担のエスクロー手数料：取引作成時の記録をそのまま表示（遡って変えない）。
  const sellerFee = Math.max(0, (tx as any).seller_fee ?? 0);
  const total = escrowBuyerTotal(tx as any);
  const optionsTotal = (tx as any).options_total ?? 0;
  const loanFee = (tx as any).loan_fee ?? 0;
  const isSeller = tx.seller_id === user.id;
  // 入金が確認されるまでは領収書にしない
  const paid = ['funds_held', 'inspection', 'title_transfer', 'completed'].includes(tx.status);
  const docName = paid ? '領収書 / 売買確認書' : 'お取引内容の確認書（領収書ではありません）';
  const esc = (v: unknown) => escapeHtml(String(v ?? '—'));
  const date = tx.updated_at?.slice(0, 10) ?? new Date().toISOString().slice(0, 10);

  const formatYen = (v: number) =>
    new Intl.NumberFormat('ja-JP', { style: 'currency', currency: 'JPY', maximumFractionDigits: 0 }).format(v);

  const html = `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${docName} #${id.slice(0, 8)} | BUYMO ダイレクト</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Helvetica Neue', Arial, 'Hiragino Kaku Gothic ProN', sans-serif; color: #1e293b; background: #f8fafc; }
    .page { max-width: 680px; margin: 40px auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 48px; }
    .logo { font-size: 28px; font-weight: 900; letter-spacing: -1px; color: #0f172a; }
    .logo { display: flex; align-items: center; gap: 8px; }
    .logo img { height: 44px; width: auto; }
    .logo span { color: #0F766E; font-size: 18px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 20px; margin-bottom: 28px; }
    .title-block h1 { font-size: 22px; font-weight: 800; margin-top: 12px; }
    .title-block p { font-size: 13px; color: #64748b; margin-top: 4px; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 28px; }
    .meta-item label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; font-weight: 600; display: block; margin-bottom: 4px; }
    .meta-item p { font-size: 15px; font-weight: 700; }
    h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; font-weight: 600; margin-bottom: 12px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 28px; }
    th, td { text-align: left; padding: 10px 0; border-bottom: 1px solid #f1f5f9; font-size: 14px; }
    th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; font-weight: 600; }
    td:last-child, th:last-child { text-align: right; }
    .total-row td { font-size: 17px; font-weight: 800; border-top: 2px solid #0f172a; border-bottom: none; padding-top: 16px; }
    .parties { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 32px; }
    .party-card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; }
    .party-card label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; font-weight: 600; display: block; margin-bottom: 6px; }
    .party-card p { font-size: 15px; font-weight: 700; }
    .footer { text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 20px; }
    .print-btn { display: inline-flex; align-items: center; gap: 8px; margin: 24px auto 0; padding: 10px 24px; background: #0f172a; color: #fff; border: none; border-radius: 8px; font-size: 14px; font-weight: 700; cursor: pointer; }
    .btn-wrap { text-align: center; }
    @media print {
      body { background: #fff; }
      .page { border: none; box-shadow: none; margin: 0; border-radius: 0; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
<div class="page">
  <div class="header">
    <div class="title-block">
      <div class="logo"><img src="/brand/buymo-logo.png" alt="BUYMO" /><span>ダイレクト</span></div>
      <h1>${docName}</h1>
      <p>取引番号: ${id}</p>
    </div>
    <div style="text-align:right">
      <p style="font-size:13px;color:#64748b;">発行日</p>
      <p style="font-weight:700;">${date}</p>
    </div>
  </div>

  <div class="meta">
    <div class="meta-item">
      <label>車両情報</label>
      <p>${esc([listing.maker, listing.model].filter(Boolean).join(' ') + (listing.year ? ` (${listing.year}年)` : ''))}</p>
    </div>
    <div class="meta-item">
      <label>車両名</label>
      <p>${esc(listing.title)}</p>
    </div>
  </div>

  <div class="parties">
    <div class="party-card">
      <label>買主</label>
      <p>${esc(buyer.display_name)}</p>
    </div>
    <div class="party-card">
      <label>売主</label>
      <p>${esc(seller.display_name)}</p>
    </div>
  </div>

  <h2>お支払い内訳</h2>
  <table>
    <thead>
      <tr><th>項目</th><th>金額</th></tr>
    </thead>
    <tbody>
      <tr><td>車両代金</td><td>${formatYen(tx.amount)}</td></tr>
      <tr><td>エスクロー手数料（買主負担・車両代金とは別）</td><td>${formatYen(tx.escrow_fee)}</td></tr>
      <tr><td>名義変更費</td><td>${tx.title_fee === 0 ? '—' : formatYen(tx.title_fee)}</td></tr>
      ${optionsTotal > 0 ? `<tr><td>オプション（陸送・保証・車庫証明など）</td><td>${formatYen(optionsTotal)}</td></tr>` : ''}
      ${loanFee > 0 ? `<tr><td>ローン手数料</td><td>${formatYen(loanFee)}</td></tr>` : ''}
      ${tx.installment_fee > 0 ? `<tr><td>カード決済手数料</td><td>${formatYen(tx.installment_fee)}</td></tr>` : ''}
      ${couponDiscount > 0 ? `<tr><td>クーポン割引</td><td>−${formatYen(couponDiscount)}</td></tr>` : ''}
    </tbody>
    <tfoot>
      <tr class="total-row"><td>合計（税込）</td><td>${formatYen(total)}</td></tr>
    </tfoot>
  </table>

  ${isSeller ? `  <h2>売主の受取（参考）</h2>
  <table>
    <tbody>
      <tr><td>車両代金</td><td>${formatYen(tx.amount)}</td></tr>
      <tr><td>エスクロー手数料（売主負担）</td><td>${sellerFee > 0 ? `−${formatYen(sellerFee)}` : formatYen(0)}</td></tr>
    </tbody>
    <tfoot>
      <tr class="total-row"><td>受取額（売主）</td><td>${formatYen(Math.max(0, tx.amount - sellerFee))}</td></tr>
    </tfoot>
  </table>` : ''}

  <p class="footer">
    本書は BUYMO ダイレクト マーケットプレイスが発行する${paid ? '電子領収書' : 'お取引内容の確認書'}です。<br/>
    取引に関するお問い合わせは ${escapeHtml(OPERATOR.email)} までご連絡ください。
  </p>

  <div class="btn-wrap no-print">
    <button class="print-btn" onclick="window.print()">
      🖨️ 印刷する / PDF保存
    </button>
  </div>
</div>
</body>
</html>`;

  return new NextResponse(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
    },
  });
}
