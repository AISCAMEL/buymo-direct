import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { MessageSquare, XCircle, CheckCircle2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { EscrowStepper } from '@/components/EscrowStepper';
import { EscrowTimeline } from '@/components/EscrowTimeline';
import { EscrowConsentGate } from '@/components/EscrowConsentGate';
import { EscrowOptionsPicker } from '@/components/EscrowOptionsPicker';
import { loadEscrowEvents } from '@/lib/escrow-events-data';
import { ReviewForm } from '@/components/ReviewForm';
import { PaymentPanel } from '@/components/PaymentPanel';
import { advanceEscrow, cancelEscrow, setTitleOption, setInstallment } from '@/app/escrow/actions';
import { TITLE_OPTIONS, PAYMENT_METHODS, INSTALLMENT_FEE, isCardAllowed, CARD_MAX_YEN } from '@/lib/constants';
import { isSquareConfigured } from '@/lib/square';
import { getBankAccount, getPricingConfig } from '@/lib/settings';
import { formatYen } from '@/lib/format';
import { EscrowPayButton } from '@/components/EscrowPayButton';
import { ExportButton } from '@/components/ExportButton';
import { ESCROW_NEXT_ACTION as NEXT_ACTION } from '@/lib/escrow';
import { escrowBuyerTotal, escrowSubtotal, splitInTwo } from '@/lib/escrow-total';
import { dealKycBlock } from '@/lib/kyc-gate';
import { escrowContractGate } from '@/lib/contracts/service';
import { StartEscrowContract } from '@/components/contracts/StartEscrowContract';
import { createServiceClient } from '@/lib/supabase/service';
import { judgeTitleTransfer } from '@/lib/title-region';
import { defaultTitleService, isKeiBody, titleOptionOf, titleServiceChoices, titleServiceFee, titleServiceLabel } from '@/lib/title-service';
import { PurchaseRoles } from '@/components/PurchaseRoles';
import { regularEscrowFeePerParty } from '@/lib/escrow-fee';
import { escrowFeeRuleOf } from '@/lib/pricing-config';
import type { EscrowStatus, TitleTransferOption, PaymentMethod } from '@/lib/types';

export const dynamic = 'force-dynamic';

type Params = Promise<{ id: string }>;

export default async function EscrowPage({ params }: { params: Params }) {
  const { id } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/escrow/${id}`);

  const { data: tx } = await supabase
    .from('escrow_transactions')
    .select('*, listings(id, title, maker, model, year, mileage_km, body_type, prefecture), conversation_id, buyer:profiles!escrow_transactions_buyer_id_fkey(id, display_name, prefecture), seller:profiles!escrow_transactions_seller_id_fkey(id, display_name)')
    .eq('id', id)
    .maybeSingle();
  if (!tx) notFound();
  if (tx.buyer_id !== user.id && tx.seller_id !== user.id) notFound();

  const listing = (tx as any).listings;
  const isBuyer = tx.buyer_id === user.id;
  const counterparty = isBuyer ? (tx as any).seller : (tx as any).buyer;

  // 自分がこの取引で相手を評価済みか
  const { data: myReview } = await supabase
    .from('reviews')
    .select('id')
    .eq('escrow_id', id)
    .eq('reviewer_id', user.id)
    .maybeSingle();
  const role: 'buyer' | 'seller' = isBuyer ? 'buyer' : 'seller';
  const events = await loadEscrowEvents(id);
  // 買主の重要事項同意（書面確認）の有無。未同意なら支払いに進めない。
  const hasConsent = events.some((e) => e.type === 'buyer_consent');
  const status = tx.status as EscrowStatus;
  const couponDiscount = (tx as any).coupon_discount ?? 0;
  const loanFeeAmt = (tx as any).loan_fee ?? 0;
  // 追加オプション（保証・車庫証明など）
  const savedOptions = (Array.isArray((tx as any).options) ? (tx as any).options : []) as { key: string; label: string; amount: number }[];
  const total = escrowBuyerTotal(tx);
  // カードが使えるか（1回・2回払いとも、小計で判定。サーバー側と同じ基準）
  const cardOk = isCardAllowed(escrowSubtotal(tx));
  // 売り手の受取内訳：取引作成時に記録した売り手負担のエスクロー手数料（seller_fee）を受取額から差し引く。
  // 個人の出品は買い手と同額。作成済みの取引は記録した金額のまま表示（遡って変えない）。
  const sellerFeeAmt = (tx as any).seller_fee ?? 0;
  const sellerPayout = Math.max(0, tx.amount - sellerFeeAmt);
  const paymentMethod = tx.payment_method as PaymentMethod | null;
  const transferReported = !!(tx as any).transfer_reported_at;
  const bankAccount = await getBankAccount();
  const pricing = await getPricingConfig();
  // 名義変更の通常/遠隔を地域から自動判定（買主の登録地域 × 車両の所在地）
  const buyerPrefecture = (tx as any).buyer?.prefecture ?? null;
  const carPrefecture = listing?.prefecture ?? null;
  const titleJudge = judgeTitleTransfer(buyerPrefecture, carPrefecture);
  const isKeiCar = isKeiBody(listing?.body_type);
  // 作成時に記録した手数料が通常料金より安ければキャンペーン適用として「通常◯円」を併記する（金額は記録どおり）。
  const regularEscrow = regularEscrowFeePerParty(tx.amount, escrowFeeRuleOf(pricing));
  const campaignNote = (fee: number) => (fee > 0 && fee < regularEscrow ? `（キャンペーン適用・通常${formatYen(regularEscrow)}）` : '');

  // 2回分割払いの状態と、次に支払う回の金額
  const installmentCount = (tx as any).installment_count ?? 1;
  const paid1 = (tx as any).installment_1_paid ?? false;
  const paid2 = (tx as any).installment_2_paid ?? false;
  const installmentLocked = paid1 || paid2; // 一部入金後は回数変更不可
  const [half1, half2] = splitInTwo(total);
  let nextCharge = total;
  let payStage = '';
  if (installmentCount === 2) {
    if (!paid1) { nextCharge = half1; payStage = '2回のうち 1回目'; }
    else if (!paid2) { nextCharge = half2; payStage = '2回のうち 2回目'; }
    else { nextCharge = 0; }
  }

  // 本人確認が済むまで、お支払いには進めない（2回払いの途中は止めない）
  const kycBlock = status === 'initiated' && !paid1
    ? await dealKycBlock(createServiceClient(), { buyerId: tx.buyer_id, sellerId: tx.seller_id, listingId: tx.listing_id, viewerId: user.id })
    : null;
  // 売買契約書（電子契約）。まだ使っていないとき・加盟店の車は active:false で、これまでの流れのまま
  const contract = await escrowContractGate(id);
  const contractOk = !contract.active || contract.ok || paid1;
  const canPay = status === 'initiated' && isBuyer && hasConsent && !kycBlock && contractOk;
  const editable = status === 'initiated' && isBuyer && !transferReported && !installmentLocked;

  const next = NEXT_ACTION[status];
  const canAct = next && (next.by === 'both' || next.by === role);
  // initiated の入金は PaymentPanel が担うため、汎用 advance ボタンは出さない
  const showAdvance = canAct && status !== 'initiated';
  const showWaiting = !!next && !showAdvance && !(status === 'initiated' && isBuyer);
  const canCancel = status === 'initiated' || status === 'funds_held';
  const isTerminal = status === 'completed' || status === 'cancelled' || status === 'disputed';

  const advanceBound = advanceEscrow.bind(null, id, status);
  const cancelBound = cancelEscrow.bind(null, id);

  // Square 設定（クライアントのカードフォーム用）
  const squareAppId = process.env.NEXT_PUBLIC_SQUARE_APPLICATION_ID;
  const squareLocationId = process.env.NEXT_PUBLIC_SQUARE_LOCATION_ID;
  const squareConfigured = isSquareConfigured() && !!squareAppId && !!squareLocationId;
  const squareSandbox = process.env.SQUARE_ENVIRONMENT !== 'production';

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-black">エスクロー取引</h1>
        <p className="text-sm text-slate-500">
          {listing?.maker} {listing?.model}「{listing?.title}」 ・ あなたは
          <span className="font-bold text-navy-600">{isBuyer ? '買主' : '売主'}</span>です
        </p>
      </div>

      {/* ステータス */}
      <div className="card p-6">
        {status === 'cancelled' ? (
          <p className="text-center font-bold text-slate-500">この取引はキャンセルされました。</p>
        ) : status === 'disputed' ? (
          <p className="text-center font-bold text-red-500">この取引は係争中です。サポートにお問い合わせください。</p>
        ) : (
          <EscrowStepper status={status} />
        )}
      </div>

      {/* 進捗タイムライン（報告＋通知） */}
      {status !== 'cancelled' && (
        <EscrowTimeline escrowId={id} events={events} viewerRole={role} />
      )}

      {/* 金額内訳 */}
      <div className="card p-6">
        <h2 className="mb-3 font-bold">お支払い内訳</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between"><dt className="text-slate-500">車両代金</dt><dd className="font-bold">{formatYen(tx.amount)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">エスクロー手数料（買主負担・車両代金とは別）</dt><dd className="text-right font-bold">{formatYen(tx.escrow_fee)}<span className="block text-[11px] font-normal text-rose-600">{campaignNote(tx.escrow_fee)}</span></dd></div>
          <div className="flex justify-between">
            <dt className="text-slate-500">{isKeiCar ? titleServiceLabel('kei') : tx.title_option === 'self' ? TITLE_OPTIONS.self.label : titleServiceLabel(tx.title_option === 'remote' ? 'remote' : 'standard')}</dt>
            <dd className="font-bold">{tx.title_fee === 0 ? '—' : formatYen(tx.title_fee)}</dd>
          </div>
          {savedOptions.map((o) => (
            <div className="flex justify-between" key={o.key}>
              <dt className="text-slate-500">{o.label}</dt>
              <dd className="font-bold">{formatYen(o.amount)}</dd>
            </div>
          ))}
          {tx.installment_fee > 0 && (
            <div className="flex justify-between">
              <dt className="text-slate-500">{installmentCount === 2 ? '2回払いの手数料' : 'クレジット決済手数料（4.2%）'}</dt>
              <dd className="font-bold">{formatYen(tx.installment_fee)}</dd>
            </div>
          )}
          {loanFeeAmt > 0 && (
            <div className="flex justify-between">
              <dt className="text-slate-500">ローン手数料</dt>
              <dd className="font-bold">{formatYen(loanFeeAmt)}</dd>
            </div>
          )}
          {couponDiscount > 0 && (
            <div className="flex justify-between text-emerald-600">
              <dt>クーポン割引</dt>
              <dd className="font-bold">−{formatYen(couponDiscount)}</dd>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base">
            <dt className="font-bold">合計（買主負担）</dt><dd className="font-black text-navy-600">{formatYen(total)}</dd>
          </div>
          {paymentMethod && (
            <div className="flex justify-between pt-1 text-xs text-slate-400">
              <dt>お支払い方法</dt><dd>{PAYMENT_METHODS[paymentMethod].label}</dd>
            </div>
          )}
        </dl>
      </div>

      {/* 売り手の受取内訳（売主本人のみ表示。買主には出さない） */}
      {!isBuyer && (
      <div className="card p-6">
        <h2 className="mb-3 font-bold">売主の受取内訳</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between"><dt className="text-slate-500">車両代金</dt><dd className="font-bold">{formatYen(tx.amount)}</dd></div>
          <div className="flex justify-between">
            <dt className="text-slate-500">エスクロー手数料（売主負担）</dt>
            <dd className="font-bold">{sellerFeeAmt === 0 ? '0円' : `−${formatYen(sellerFeeAmt)}${campaignNote(sellerFeeAmt)}`}</dd>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base">
            <dt className="font-bold">受取額（売主）</dt><dd className="font-black text-emerald-600">{formatYen(sellerPayout)}</dd>
          </div>
        </dl>
      </div>
      )}

      {/* 名義変更代行（エスクローでは必須・買い手負担。取引開始前・買主のみ区分を変更可）。
          「自分で手続き」は選べない。軽自動車は区分1つ、普通車は遠隔（標準）／近隣・封印不要。 */}
      {editable && (
        <div className="card p-6">
          <h2 className="mb-1 font-bold">名義変更代行（エスクロー利用時は必須）</h2>
          <p className="mb-3 text-xs text-slate-500">行政書士が書類作成・運輸支局での移転登録を代行します（買い手負担・外せません）。必要書類のご用意・ご返送はお客様に行っていただきます。</p>
          {/* 地域による自動判定の案内 */}
          {titleJudge.distance !== 'unknown' ? (
            <div className={`mb-3 rounded-lg border p-3 text-xs leading-relaxed ${titleJudge.distance === 'far' ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
              <p className="font-bold">
                自動判定：あなたの登録地域「{titleJudge.buyerRegion}」と車両の所在地「{titleJudge.carRegion}」は
                <span className="mx-0.5">{titleJudge.distance === 'far' ? '遠距離' : '近距離'}</span>です。
              </p>
              <p className="mt-0.5">
                {isKeiCar
                  ? '軽自動車は封印がないため、軽自動車の名義変更代行で対応します。'
                  : titleJudge.distance === 'far'
                  ? '出張封印・行政書士込みの「遠隔」（標準）で手続きします。'
                  : '近隣で出張封印が不要な場合は「近隣・封印不要」の区分を選べます。'}
              </p>
            </div>
          ) : (
            <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
              登録地域が未設定のため自動判定できません。遠方前提の「遠隔」（標準）で計算しています。<Link href="/dashboard/profile" className="font-bold text-accent-600 hover:underline">プロフィールで地域を設定</Link>すると、近隣かどうかを自動で判定します。
            </div>
          )}
          <div className="space-y-2">
            {titleServiceChoices(isKeiCar).filter((c) => !(c === 'standard' && titleJudge.distance === 'far')).map((svc) => {
              const key = titleOptionOf(svc);
              const opt = { label: titleServiceLabel(svc), desc: svc === 'remote' ? '遠方前提の標準。出張封印と行政書士の手続きを含みます' : svc === 'standard' ? '同一地方（近隣）で出張封印が不要な場合' : '軽自動車（封印なし）', fee: titleServiceFee(svc, pricing) };
              const selected = isKeiCar || tx.title_option === key;
              const recommended = !isKeiCar && defaultTitleService(false, titleJudge.distance) === svc;
              const setBound = setTitleOption.bind(null, id, key);
              return (
                <form action={setBound} key={key}>
                  <button
                    className={`flex w-full items-center justify-between rounded-lg border p-3 text-left transition ${
                      selected ? 'border-navy-400 bg-navy-50' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span>
                      <span className="font-bold">
                        {opt.label}
                        {recommended && <span className="ml-2 rounded-full bg-accent-100 px-2 py-0.5 text-[10px] font-bold text-accent-700">推奨</span>}
                      </span>
                      <span className="block text-xs text-slate-500">{opt.desc}</span>
                    </span>
                    <span className="shrink-0 font-bold">{opt.fee === 0 ? '無料' : formatYen(opt.fee)}</span>
                  </button>
                </form>
              );
            })}
          </div>
        </div>
      )}

      {/* お客様がやること／BUYMOがやること（購入手続きの分担） */}
      <div className="card p-6">
        <h2 className="mb-3 font-bold">購入手続きの分担</h2>
        <PurchaseRoles pricing={pricing} />
      </div>

      {/* 追加オプション（保証・車庫証明）。取引開始前・買主のみ。支払総額へ反映。 */}
      {editable && (
        <EscrowOptionsPicker
          escrowId={id}
          vehicle={{
            year: listing?.year,
            mileageKm: listing?.mileage_km,
            maker: listing?.maker,
            bodyType: listing?.body_type,
          }}
          warrantyAdjustPercent={pricing.warrantyAdjustPercent}
          garageProofFee={pricing.garageProofFee}
          saved={savedOptions}
        />
      )}

      {/* 購入前の重要事項同意（必須）。同意するまで支払いには進めない。 */}
      {status === 'initiated' && isBuyer && !hasConsent && (
        <EscrowConsentGate escrowId={id} escrowFee={tx.escrow_fee} sellerFee={sellerFeeAmt} />
      )}

      {/* 売買契約書（電子契約） */}
      {contract.active && (contract.contract || status === 'initiated') && (
        <div className="card p-6" data-part="escrow-contract">
          <h2 className="mb-1 font-bold">売買契約書</h2>
          {status === 'initiated' && contract.message && <p className="mb-3 text-sm text-slate-600">{contract.message}</p>}
          {contract.contract && !(contract.stale && status === 'initiated') && <Link href={`/contracts/${contract.contract.id}`} className="btn-outline">契約書を開く</Link>}
          {status === 'initiated' && !transferReported && (!contract.contract || contract.stale) && <StartEscrowContract escrowId={id} label={contract.contract ? '契約書を作り直す' : '契約書を作る'} />}
        </div>
      )}

      {/* 入金（取引開始前・買主のみ・同意後）：支払い方法選択＋Square決済 */}
      {kycBlock && (
        <div className="card border-amber-200 bg-amber-50 p-6">
          <h2 className="mb-1 font-bold text-amber-900">お支払いの前に本人確認が必要です</h2>
          <p className="text-sm text-amber-900">{kycBlock.message}</p>
          {kycBlock.self && <Link href="/dashboard/kyc" className="btn-accent mt-3 inline-flex">本人確認へ進む</Link>}
        </div>
      )}
      {canPay && (
        <PaymentPanel
          escrowId={id}
          currentMethod={paymentMethod}
          subtotal={escrowSubtotal(tx)}
          total={total}
          couponDiscount={couponDiscount}
          installments={installmentCount}
          locked={installmentLocked}
          squareConfigured={squareConfigured}
          squareAppId={squareAppId}
          squareLocationId={squareLocationId}
          squareSandbox={squareSandbox}
          bankAccount={bankAccount}
          transferReported={transferReported}
        />
      )}

      {/* 支払い回数（カードの1回あたり上限が不安な場合に2回へ分割） */}
      {canPay && cardOk && !transferReported && (
        <div className="card p-6">
          <h2 className="mb-1 font-bold">お支払い回数</h2>
          <p className="mb-3 text-sm text-slate-500">
            カードの1回あたりの上限などで一括決済ができない場合、2回に分けてお支払いいただけます（分割時は手数料 {formatYen(INSTALLMENT_FEE)} を上乗せ）。
          </p>
          <div className="grid grid-cols-2 gap-2">
            {([1, 2] as const).map((n) => {
              const selected = installmentCount === n;
              const bound = setInstallment.bind(null, id, n);
              return (
                <form action={bound} key={n}>
                  <button
                    disabled={installmentLocked}
                    className={`w-full rounded-lg border p-3 text-center transition disabled:opacity-60 ${
                      selected ? 'border-navy-400 bg-navy-50 text-navy-700' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className="block text-sm font-bold">{n === 1 ? '1回で支払う' : '2回に分けて支払う'}</span>
                    <span className="block text-xs text-slate-500">
                      {n === 1 ? '一括' : `手数料 +${formatYen(INSTALLMENT_FEE)}`}
                    </span>
                  </button>
                </form>
              );
            })}
          </div>
          {installmentCount === 2 && (
            <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
              <p className="flex justify-between"><span>1回目</span><span className={`font-bold ${paid1 ? 'text-emerald-600' : ''}`}>{formatYen(half1)}{paid1 ? '（入金済み）' : ''}</span></p>
              <p className="mt-1 flex justify-between"><span>2回目</span><span className={`font-bold ${paid2 ? 'text-emerald-600' : ''}`}>{formatYen(half2)}{paid2 ? '（入金済み）' : ''}</span></p>
              {installmentLocked && <p className="mt-2 text-slate-400">※ 入金開始後は回数を変更できません。</p>}
            </div>
          )}
        </div>
      )}

      {/* Square Checkout Link による支払い（カード上限内かつ同意後のみ表示） */}
      {canPay && !transferReported && paymentMethod === 'credit' && nextCharge > 0 && cardOk && (
        <div className="card p-6">
          <h2 className="mb-2 font-bold">Squareの決済ページで支払う</h2>
          <p className="mb-4 text-sm text-slate-500">
            Square がホストする安全な決済ページにリダイレクトして、カード情報を入力いただけます。
            {payStage && <span className="ml-1 font-bold text-navy-600">（{payStage}）</span>}
          </p>
          <EscrowPayButton escrowId={id} amount={nextCharge} note={payStage || undefined} />
        </div>
      )}

      {/* カード上限超：事前に「カード不可・銀行振込へ」を明示 */}
      {canPay && nextCharge > 0 && !cardOk && (
        <div className="card p-6">
          <h2 className="mb-1 font-bold">お支払いについて</h2>
          <p className="text-sm text-slate-600">
            お支払い総額が <span className="font-bold">{formatYen(CARD_MAX_YEN)}</span> を超えるため、クレジットカード決済はご利用いただけません。
            <span className="font-bold text-navy-700">銀行振込</span>でのお支払いをお選びください（上の「お支払い方法」）。
          </p>
          <p className="mt-1 text-xs text-slate-400">※ カード決済は {formatYen(CARD_MAX_YEN)} までのお取引が対象です。</p>
        </div>
      )}

      {/* アクション */}
      {!isTerminal && (
        <div className="card space-y-3 p-6">
          {(showAdvance || showWaiting) && next && (
            <p className="text-sm text-slate-500">{next.hint}</p>
          )}
          {showAdvance ? (
            <form action={advanceBound}>
              <button className="btn-accent w-full py-3 text-base">{next!.label}</button>
            </form>
          ) : showWaiting ? (
            <p className="rounded-lg bg-slate-50 p-3 text-center text-sm text-slate-500">
              相手（{next!.by === 'buyer' ? '買主' : '売主'}）の操作を待っています。
            </p>
          ) : null}

          <div className="flex gap-2">
            {tx.conversation_id && (
              <Link href={`/messages/${tx.conversation_id}`} className="btn-outline flex-1">
                <MessageSquare className="h-4 w-4" /> メッセージ
              </Link>
            )}
            {canCancel && (
              <form action={cancelBound} className="flex-1">
                <button className="btn-outline w-full text-red-600">
                  <XCircle className="h-4 w-4" /> 取引をキャンセル
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {status === 'completed' && (
        <>
          <div className="card flex items-center gap-3 bg-emerald-50 p-6">
            <CheckCircle2 className="h-8 w-8 text-emerald-500" />
            <div className="flex-1">
              <p className="font-bold text-emerald-700">取引が完了しました！</p>
              <p className="text-sm text-emerald-600">売主への送金と名義変更が完了しています。ありがとうございました。</p>
            </div>
            <ExportButton href={`/api/export/invoice/${id}`} label="領収書を表示" newTab />
          </div>

          {myReview ? (
            <div className="card p-6 text-center text-sm text-slate-500">
              {counterparty?.display_name ?? '相手'} さんへの評価を投稿済みです。ありがとうございました。
            </div>
          ) : counterparty ? (
            <ReviewForm
              escrowId={id}
              revieweeId={counterparty.id}
              revieweeName={counterparty.display_name ?? '取引相手'}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
