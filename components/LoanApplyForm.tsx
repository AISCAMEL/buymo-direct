'use client';

import { mailNote, type ReceiptMail } from '@/lib/receipt';
import { useState, useCallback } from 'react';
import Link from 'next/link';
import { CheckCircle2, Loader2, ShieldCheck, Info } from 'lucide-react';
import { submitLoanApplication } from '@/app/loan/actions';
import { LOAN_APR_FROM } from '@/lib/constants';
import { LOAN_TERMS } from '@/lib/loan';
import { buyerSimulation } from '@/lib/fees';
import { WarrantyPicker } from '@/components/WarrantyPicker';
import { WarrantySizeEstimate } from '@/components/WarrantySizeEstimate';
import { PRICING_DEFAULTS, escrowFeeRuleOf, type PricingConfig } from '@/lib/pricing-config';
import { escrowFeeRuleLabel, campaignEndLabel } from '@/lib/escrow-fee';
import { isKeiBody, titleServiceChoices, titleServiceFee, titleServiceLabel, type TitleService } from '@/lib/title-service';
import { formatYen } from '@/lib/format';

const EMPLOYMENTS = ['正社員', '契約・派遣', '自営業', 'パート・アルバイト', '年金', 'その他'];

type Vehicle = { year?: number; mileageKm?: number; maker?: string; bodyType?: string };

type Prefill = {
  down?: number; term?: number; apr?: number; garage?: boolean;
  warrantyFee?: number; warrantyLabel?: string; transportFee?: number; fromSim?: boolean;
  escrow?: boolean;
  /** 名義変更代行の区分（remote/standard/kei）。'none' はエスクローOFFで付けない */
  title?: TitleService | 'none';
};

export function LoanApplyForm({
  listingId,
  listingTitle,
  defaultPrice,
  defaultEmail,
  vehicle = {},
  pricing = PRICING_DEFAULTS,
  prefill,
}: {
  listingId?: string;
  listingTitle?: string;
  defaultPrice: number;
  defaultEmail: string;
  vehicle?: Vehicle;
  pricing?: PricingConfig;
  prefill?: Prefill;
}) {
  const simMode = !!prefill?.fromSim;
  const [price, setPrice] = useState(defaultPrice);
  const [down, setDown] = useState(prefill?.down ?? 0);
  const [term, setTerm] = useState(prefill?.term ?? 60);
  const [apr, setApr] = useState(Math.max(LOAN_APR_FROM, prefill?.apr ?? LOAN_APR_FROM));

  // 名義変更代行：エスクローON＝必須（外せない）、OFF＝任意。普通車は遠方前提の遠隔が標準、近隣で封印不要なら通常。軽は1区分。
  const isKei = isKeiBody(vehicle.bodyType);
  const [titleService, setTitleService] = useState<TitleService>(isKei ? 'kei' : prefill?.title === 'standard' ? 'standard' : 'remote');
  const [titleOptIn, setTitleOptIn] = useState(prefill?.title !== 'none');
  // エスクロー決済（任意・買い手と売り手の双方から同額）。希望・選択したときだけ手数料がかかる。
  const [useEscrow, setUseEscrow] = useState(prefill?.escrow ?? true);
  const escrowRuleLabel = escrowFeeRuleLabel(escrowFeeRuleOf(pricing));
  // 選択オプション（車庫証明は原則お客様が取得して本部へ送付。代行は任意）
  const [garageProof, setGarageProof] = useState(prefill?.garage ?? false);
  const [warrantyFee, setWarrantyFee] = useState(prefill?.warrantyFee ?? 0);   // 税込（WarrantyPickerから）
  const [warrantyLabel, setWarrantyLabel] = useState(prefill?.warrantyLabel ?? '');
  const [editWarranty, setEditWarranty] = useState(!simMode); // シミュレーションから来たら最初は選び直さない
  const [optTransport, setOptTransport] = useState((prefill?.transportFee ?? 0) > 0);
  const [transportFee, setTransportFee] = useState(prefill?.transportFee ?? 0);

  const onWarranty = useCallback((fee: number, label: string) => { setWarrantyFee(fee); setWarrantyLabel(label); }, []);

  const effApr = Math.max(LOAN_APR_FROM, apr);
  const sim = buyerSimulation({
    price, useEscrow, isKei, titleService, titleOptIn, garageProof, warrantyFee,
    transportFee: optTransport ? Math.max(0, transportFee) : 0,
    useLoan: true, downPayment: down, aprPercent: effApr, months: term,
  }, pricing);
  const quote = sim.quote;
  const campaignEnd = campaignEndLabel(pricing.escrowFeeCampaign);
  const escrowFeeText = sim.campaignActive && sim.regularBuyerEscrow !== quote.escrow
    ? `通常${formatYen(sim.regularBuyerEscrow)}→キャンペーン${formatYen(quote.escrow)}（${campaignEnd}まで）`
    : formatYen(quote.escrow);
  const garageFee = sim.garageFee;
  const transferPrice = sim.titleFee;
  const optionsTotal = sim.optionsTotal;

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneId, setDoneId] = useState<string | null>(null);
  const [mail, setMail] = useState<ReceiptMail>('none');

  function breakdownText(): string {
    const lines = [
      '【お支払い内訳（目安）】',
      `車両価格: ${formatYen(price)}`,
      useEscrow ? `エスクロー手数料（買い手負担）: ${escrowFeeText}` : 'エスクロー: 利用しない（手数料0円）',
      sim.titleIncluded ? `${titleServiceLabel(sim.titleService)}${sim.titleRequired ? '（必須）' : ''}: ${formatYen(transferPrice)}` : '名義変更代行: なし（エスクロー未利用・ご自身で手続き）',
    ];
    if (garageProof) lines.push(`車庫証明取得代行: ${formatYen(garageFee)}`);
    if (warrantyFee > 0) lines.push(`${warrantyLabel || '保証'}: ${formatYen(warrantyFee)}`);
    lines.push(optTransport ? `陸送でお届け: ${formatYen(Math.max(0, transportFee))}` : '受け取り: 自分で引き取り（陸送なし）');
    lines.push(`ローン手数料(3.6%): ${formatYen(quote.loanFee)}`);
    lines.push(`お支払い総額: ${formatYen(quote.grandTotal)}`);
    lines.push(`頭金: ${formatYen(down)} / 融資額: ${formatYen(quote.financed)} / ${term}回 / 年率${effApr}% / 月々 ${formatYen(quote.monthly)}`);
    return lines.join('\n');
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const userNote = String(fd.get('note') || '').trim();
    const note = [userNote, breakdownText()].filter(Boolean).join('\n\n');
    // 生年：数字のみ取り出し、先頭4桁を「年」として採用（生年月日を入れても年だけ使う）
    const birthDigits = String(fd.get('birth_year') || '').replace(/[^0-9]/g, '');
    const birthYear = birthDigits ? Number(birthDigits.slice(0, 4)) : undefined;
    const res = await submitLoanApplication({
      listingId,
      fullName: String(fd.get('full_name')),
      phone: String(fd.get('phone')),
      email: String(fd.get('email')),
      birthYear,
      annualIncome: fd.get('annual_income') ? Number(fd.get('annual_income')) : undefined,
      employment: String(fd.get('employment')) || undefined,
      vehiclePrice: price,
      downPayment: down,
      termMonths: term,
      escrowFee: quote.escrow,
      optionsTotal,
      loanFee: quote.loanFee,
      note,
    });
    if (res.error) {
      setError(res.error);
      setBusy(false);
    } else {
      setMail(res.mail ?? 'none');
      setDoneId(res.id ?? 'ok');
    }
  }

  if (doneId) {
    return (
      <div className="card space-y-3 p-8 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
        <h2 className="text-xl font-black">お申し込みを受け付けました</h2>
        <p className="text-sm text-slate-600">
          この内容で受付しました。<strong>担当が正式な申請フォームをメールでお送りします</strong>ので、
          ご記入・ご返送ください。審査状況はマイページでも確認できます。
        </p>
        {mail !== 'none' && <p className="text-sm text-slate-600">{mailNote(mail)}</p>}
        <div className="flex justify-center gap-2 pt-2">
          <Link href="/dashboard/loans" className="btn-primary">申込状況を見る</Link>
          <Link href="/listings" className="btn-outline">車を探す</Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {/* 試算 */}
      <div className="card space-y-3 p-5">
        <h2 className="font-bold">借入条件・試算</h2>
        {listingTitle && <p className="text-sm text-slate-500">対象車両：{listingTitle}</p>}
        {simMode && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">商品ページのシミュレーション内容を引き継ぎました。ここで調整もできます。</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs">
            <span className="font-bold text-slate-700">車両価格(円)</span>
            <input type="number" min={1} className="input mt-1" value={price || ''} onChange={(e) => setPrice(Math.max(0, Number(e.target.value)))} />
          </label>
          <label className="text-xs">
            <span className="font-bold text-slate-700">頭金(円)</span>
            <input type="number" min={0} step={10000} className="input mt-1" value={down || ''} onChange={(e) => setDown(Math.max(0, Number(e.target.value)))} placeholder="0" />
          </label>
          <label className="text-xs">
            <span className="font-bold text-slate-700">支払回数</span>
            <select className="input mt-1" value={term} onChange={(e) => setTerm(Number(e.target.value))}>
              {LOAN_TERMS.map((m) => <option key={m} value={m}>{m}回</option>)}
            </select>
          </label>
          <label className="text-xs">
            <span className="font-bold text-slate-700">年率(%)<span className="ml-1 font-normal text-slate-400">最低{LOAN_APR_FROM}</span></span>
            <input type="number" min={LOAN_APR_FROM} step={0.1} className="input mt-1" value={apr}
              onChange={(e) => setApr(Number(e.target.value))}
              onBlur={(e) => setApr(Math.max(LOAN_APR_FROM, Number(e.target.value) || LOAN_APR_FROM))} />
          </label>
        </div>
      </div>

      {/* 自動で含まれるもの＋オプション */}
      <div className="card space-y-3 p-5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-navy-500" />
          <h2 className="font-bold">安心の取引（エスクローは任意・利用時は名義変更代行が必須）</h2>
        </div>
        <div className="space-y-2">
          {/* 任意：エスクロー（買い手・売り手の双方から同額） */}
          <label className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 ${useEscrow ? 'border-navy-400 bg-navy-50' : 'border-slate-200'}`}>
            <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300" checked={useEscrow} onChange={(e) => setUseEscrow(e.target.checked)} />
            <div className="flex-1">
              <p className="text-sm font-bold text-navy-800">エスクロー決済を利用する <span className="ml-1 rounded-full bg-slate-400 px-1.5 py-0.5 text-[10px] font-black text-white">任意</span></p>
              <p className="mt-0.5 text-xs text-slate-500">代金を安全にお預かりする仕組み。手数料は買い手・売り手の双方から同額（税込）：{escrowRuleLabel}。利用すると名義変更代行が必須になります。利用しない場合は0円です。</p>
            </div>
            <span className="text-right text-sm font-bold text-accent-600">{escrowFeeText}</span>
          </label>
          {/* 名義変更代行：エスクローON＝必須／OFF＝任意 */}
          <div className={`rounded-xl border-2 p-3 ${sim.titleIncluded ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200'}`}>
            <div className="flex items-start justify-between gap-3">
              <label className="flex flex-1 items-start gap-3">
                <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300" checked={sim.titleIncluded} disabled={sim.titleRequired} onChange={(e) => setTitleOptIn(e.target.checked)} />
                <span>
                  <span className="text-sm font-bold text-navy-800">名義変更代行 {sim.titleRequired ? <span className="ml-1 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-black text-white">エスクロー利用時は必須</span> : <span className="ml-1 rounded-full bg-slate-400 px-1.5 py-0.5 text-[10px] font-black text-white">任意</span>}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">行政書士が書類作成・移転登録を代行（買い手負担）。必要書類のご用意・ご返送はお客様です。</span>
                </span>
              </label>
              <span className="text-sm font-bold text-accent-600">{formatYen(titleServiceFee(sim.titleService, pricing))}</span>
            </div>
            {sim.titleIncluded && !isKei && (
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {titleServiceChoices(false).map((s) => (
                  <label key={s} className={`flex cursor-pointer items-center justify-between rounded-lg border px-2 py-1.5 text-xs font-bold ${titleService === s ? 'border-navy-500 bg-white text-navy-700' : 'border-slate-200 text-slate-500'}`}>
                    <span><input type="radio" name="title-service" className="mr-1.5" checked={titleService === s} onChange={() => setTitleService(s)} />{s === 'remote' ? '遠方（出張封印・行政書士込み）【標準】' : '近隣で封印不要'}</span>
                    <span>{formatYen(titleServiceFee(s, pricing))}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        <h2 className="pt-2 font-bold">オプション（必要に応じて選択）</h2>
        <div className="space-y-2">
          {/* 車庫証明取得代行 */}
          <label className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 transition ${garageProof ? 'border-navy-400 bg-navy-50' : 'border-slate-200'}`}>
            <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300" checked={garageProof} onChange={(e) => setGarageProof(e.target.checked)} />
            <div className="flex-1">
              <span className="text-sm font-bold text-navy-800">車庫証明取得代行（任意）</span>
              <p className="mt-0.5 text-xs text-slate-500">車庫証明は原則お客様が警察署で取得し、本部へ送付してください。ご自身で取得できない方だけ追加できます。</p>
            </div>
            <span className="shrink-0 text-sm font-bold text-accent-600">{formatYen(pricing.garageProofFee)}</span>
          </label>

          {/* 保証（シミュレーションの内容を反映。変更も可） */}
          {simMode && !editWarranty ? (
            <div className="flex items-start justify-between rounded-xl border-2 border-slate-200 p-3">
              <div>
                <p className="text-sm font-bold text-navy-800">故障保証</p>
                <p className="mt-0.5 text-xs text-slate-500">{warrantyFee > 0 ? (warrantyLabel || '保証あり') : 'なし（保証をつけない）'}</p>
                <button type="button" onClick={() => { setEditWarranty(true); setWarrantyFee(0); setWarrantyLabel(''); }} className="mt-1 text-xs font-bold text-accent-600 hover:underline">保証を選び直す</button>
              </div>
              <span className="shrink-0 text-sm font-bold text-accent-600">{warrantyFee > 0 ? formatYen(warrantyFee) : '—'}</span>
            </div>
          ) : (!vehicle.maker && !vehicle.bodyType) ? (
            // 車が未確定（手動入力）のとき：車両サイズから故障保証を概算
            <WarrantySizeEstimate onChange={onWarranty} defaultYear={vehicle.year} defaultMileageKm={vehicle.mileageKm} />
          ) : (
            <WarrantyPicker vehicle={vehicle} onChange={onWarranty} adjustPercent={pricing.warrantyAdjustPercent} />
          )}

          {/* 受け取り方法（引き取り or 陸送でお届け） */}
          <div className="rounded-xl border-2 border-slate-200 p-3">
            <p className="text-sm font-bold text-navy-800">車の受け取り方法</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => setOptTransport(false)}
                className={`rounded-xl border-2 p-3 text-left transition ${!optTransport ? 'border-navy-500 bg-navy-50' : 'border-slate-200'}`}>
                <p className="text-sm font-bold text-navy-800">自分で引き取り</p>
                <p className="text-xs text-slate-500">出品者のもとへ受け取りに行く</p>
                <p className="mt-1 text-sm font-bold text-emerald-600">無料</p>
              </button>
              <button type="button" onClick={() => setOptTransport(true)}
                className={`rounded-xl border-2 p-3 text-left transition ${optTransport ? 'border-navy-500 bg-navy-50' : 'border-slate-200'}`}>
                <p className="text-sm font-bold text-navy-800">陸送でお届け</p>
                <p className="text-xs text-slate-500">自宅など指定場所へお届け（ZERO手配）</p>
                <p className="mt-1 text-sm font-bold text-accent-600">{optTransport && transportFee > 0 ? formatYen(transportFee) : '料金を入力'}</p>
              </button>
            </div>
            {optTransport && (
              <div className="mt-2">
                <p className="mb-1 text-xs text-slate-500">
                  金額は<Link href="/transport" target="_blank" className="text-accent-600 underline">陸送シミュレーション</Link>でご確認のうえ入力してください
                </p>
                <input type="number" min={0} step={1000} className="input w-40" value={transportFee || ''} onChange={(e) => setTransportFee(Math.max(0, Number(e.target.value)))} placeholder="例）44000" />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 合計（自動計算） */}
      <div className="card space-y-2 p-5">
        <h2 className="font-bold">お支払い総額（自動計算）</h2>
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-slate-500">車両価格</dt><dd className="font-bold">{formatYen(price)}</dd></div>
          {useEscrow && <div className="flex justify-between"><dt className="text-slate-500 inline-flex items-center gap-1">エスクロー手数料（買い手負担）<Info className="h-3 w-3 text-slate-400" /></dt><dd className="text-right font-bold">{escrowFeeText}</dd></div>}
          {sim.titleIncluded && <div className="flex justify-between"><dt className="text-slate-500">{titleServiceLabel(sim.titleService)}{sim.titleRequired ? '（必須）' : ''}</dt><dd className="font-bold">{formatYen(transferPrice)}</dd></div>}
          {garageProof && <div className="flex justify-between"><dt className="text-slate-500">車庫証明取得代行</dt><dd className="font-bold">{formatYen(garageFee)}</dd></div>}
          {warrantyFee > 0 && <div className="flex justify-between"><dt className="text-slate-500">{warrantyLabel || '保証'}</dt><dd>{formatYen(warrantyFee)}</dd></div>}
          {optTransport && transportFee > 0 && <div className="flex justify-between"><dt className="text-slate-500">陸送でお届け</dt><dd>{formatYen(transportFee)}</dd></div>}
          <div className="flex justify-between"><dt className="text-slate-500">ローン手数料（3.6%）</dt><dd className="font-bold">{formatYen(quote.loanFee)}</dd></div>
          <div className="mt-1 flex justify-between border-t border-slate-100 pt-2 text-base">
            <dt className="font-black text-navy-800">お支払い総額</dt>
            <dd className="font-black text-navy-800">{formatYen(quote.grandTotal)}</dd>
          </div>
        </dl>
        <div className="mt-2 rounded-lg bg-navy-50 p-3 text-center">
          <span className="text-xs text-slate-500">月々のお支払い（年率{effApr}%目安・頭金{formatYen(down)}）</span>
          <p className="text-2xl font-black text-navy-600">{formatYen(quote.monthly)}<span className="text-sm">/月</span></p>
          <span className="text-xs text-slate-400">融資額 {formatYen(quote.financed)} / {term}回</span>
        </div>
        <p className="text-xs text-slate-400">※ ローン購入ではエスクロー決済が自動で適用されます。金額はすべて目安です。</p>
      </div>

      {/* 申込者情報 */}
      <div className="card space-y-4 p-5">
        <h2 className="font-bold">お客様情報</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">氏名 *</label>
            <input name="full_name" required className="input" placeholder="山田 太郎" />
          </div>
          <div>
            <label className="label">電話番号</label>
            <input name="phone" type="tel" className="input" placeholder="09012345678（任意）" />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">メールアドレス *</label>
            <input name="email" required type="email" className="input" defaultValue={defaultEmail} />
          </div>
          <div>
            <label className="label">生年（西暦・4桁）</label>
            <input
              name="birth_year"
              type="text"
              inputMode="numeric"
              maxLength={4}
              pattern="[0-9]{4}"
              className="input"
              placeholder="例：1981"
              onInput={(e) => { e.currentTarget.value = e.currentTarget.value.replace(/[^0-9]/g, '').slice(0, 4); }}
            />
            <p className="mt-0.5 text-xs text-slate-400">西暦の「年」を4桁で（例：1981）。月日は不要です。</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">年収（万円）</label>
            <input name="annual_income" type="number" min={0} step={10} className="input" placeholder="400" />
          </div>
          <div>
            <label className="label">雇用形態</label>
            <select name="employment" className="input">
              <option value="">選択してください</option>
              {EMPLOYMENTS.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="label">ご要望・備考</label>
          <textarea name="note" rows={3} className="input" placeholder="希望条件・連絡可能な時間帯など" />
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}

      <p className="text-xs text-slate-400">
        ※ まずはお名前・メールアドレスで受付します。受付後、担当が<strong>正式な申請フォーム</strong>をメールでお送りします。
        金利・借入可否は提携ローン会社の審査により決定します。
      </p>

      <button type="submit" disabled={busy} className="btn-accent w-full py-3 text-base">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} この内容で申し込む（無料）
      </button>
    </form>
  );
}
