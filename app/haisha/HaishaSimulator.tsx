'use client';

import { ReceiptNotice } from '@/components/ReceiptNotice';
import { toReceipt, type Receipt } from '@/lib/receipt';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Calculator, Loader2, CheckCircle2, AlertTriangle, Info, FileText, ArrowRight, X as XIcon, RotateCcw, Eye } from 'lucide-react';
import { formatYen } from '@/lib/format';
import {
  PREF_ORDER, PREF_NOTE, OUT_OF_TABLE, SIDE_PREFS, DISP_CLASSES, WEIGHT_CLASSES, MILEAGE_OPTIONS,
  OWNER_LABELS, RUN_LABELS, calcHaishaPrice, calcHaishaRefund, requiredHaishaDocs, type HaishaInput,
} from '@/lib/haisha';
import { HAISHA_MAKERS, FREE_MODEL, haishaModelGroups } from '@/lib/haisha-models';

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: CURRENT_YEAR - 1990 + 1 }, (_, i) => CURRENT_YEAR - i);
const MISSING_ITEMS: { value: string; label: string }[] = [
  { value: 'battery', label: 'バッテリー欠品' },
  { value: 'muffler', label: 'マフラー・触媒欠品' },
  { value: 'tire', label: 'タイヤ・ホイールなし' },
  { value: 'ext', label: '外装パーツ欠品' },
  { value: 'engine', label: 'エンジン・ミッションなし' },
  { value: 'doc', label: '車検証なし（再発行）' },
  { value: 'recycle', label: 'リサイクル料金 未預託' },
];
const KEY_LABELS: Record<string, string> = { ok: 'あり', nokey: 'なし' };
const REP_LABELS: Record<string, string> = { no: 'なし', yes: 'あり' };
const MATSU_LABELS: Record<string, string> = { eikyu: '永久抹消（解体）', ichiji: '一時抹消' };
const STALE_MSG = '入力が変わりました。再度「その場で金額を提示する」を押して金額をご確認ください。';
const UNSET = -1; // 番号で選ぶ項目（排気量・重量・車検残り）の「未選択」

export function HaishaSimulator() {
  // 初期値は空・未選択（利用者が選んでいない値を、選択済みに見せない）
  const [maker, setMaker] = useState('');
  const [model, setModel] = useState('');
  const [modelFree, setModelFree] = useState(false); // 車名を自由入力中（候補にない車名・その他）
  const [year, setYear] = useState<number | ''>('');
  const [body, setBody] = useState('');
  const [color, setColor] = useState('');
  const [pref, setPref] = useState('');
  const [side, setSide] = useState('');
  const [dispIdx, setDispIdx] = useState(UNSET);
  const [weightIdx, setWeightIdx] = useState(UNSET);
  const [mileage, setMileage] = useState('');
  const [run, setRun] = useState('');
  const [keyState, setKeyState] = useState('');
  const [shaken, setShaken] = useState(UNSET);
  const [rep, setRep] = useState('');
  const [missing, setMissing] = useState<string[]>([]);
  const [owner, setOwner] = useState('');
  const [matsu, setMatsu] = useState('');
  const [presentError, setPresentError] = useState<string | null>(null);

  const [shown, setShown] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  // 金額を提示したときの入力（これと今の入力が違えば、表示中の結果は古い＝無効）
  const [quotedKey, setQuotedKey] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // 申込フォーム
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const [agree, setAgree] = useState(false); // 個人情報の取り扱いへの同意（初期は未チェック）
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Receipt | null>(null);

  const sideNeeded = SIDE_PREFS.includes(pref);
  const input: HaishaInput = {
    pref, side, dispIdx, weightIdx, mileage, run, key: keyState, shakenMonths: shaken, rep, missing, owner, matsu,
  };
  const price = useMemo(() => calcHaishaPrice(input), [pref, side, dispIdx, run, keyState, missing]);
  const refund = useMemo(() => calcHaishaRefund(input), [dispIdx, weightIdx, shaken, matsu]);
  const docs = requiredHaishaDocs(owner);

  const modelGroups = useMemo(() => haishaModelGroups(maker), [maker]);
  const hasModelChoices = modelGroups.length > 0;
  const freeInput = !hasModelChoices || modelFree;

  // 査定に関わる全項目（メーカー〜抹消区分）。どれかが変われば古い結果は無効にする
  const inputKey = JSON.stringify([
    maker, model.trim(), year, body, color.trim(), pref, sideNeeded ? side : '', dispIdx, weightIdx, mileage,
    run, keyState, shaken, rep, [...missing].sort(), owner, matsu,
  ]);
  const stale = shown && quotedKey !== inputKey;

  function changeMaker(v: string) {
    // メーカーを変えたら、選択済み・入力済みの車名（自由入力も含む）をクリア
    setMaker(v);
    setModel('');
    setModelFree(false);
  }

  // 金額の算定に必要な項目（未選択のままでは金額を出さない）
  const requiredMissing = [
    !maker && 'メーカー',
    year === '' && '初度登録(年)',
    !pref && '都道府県',
    sideNeeded && !side && '地域（太平洋側／日本海側）',
    dispIdx === UNSET && '排気量区分',
    weightIdx === UNSET && '車両重量',
    !run && '自走・損傷',
    !keyState && '鍵',
    shaken === UNSET && '車検残り',
    !owner && '車検証の名義',
    !matsu && '抹消区分',
  ].filter((x): x is string => !!x);

  function present() {
    if (requiredMissing.length) {
      setPresentError(`未選択の項目があります：${requiredMissing.join('、')}`);
      return;
    }
    setPresentError(null);
    setQuotedKey(inputKey);
    setShown(true);
    setShowForm(false);
    setModalOpen(true);
  }

  function openForm() {
    setModalOpen(false);
    setShowForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  // 表示用（計算ロジックは lib/haisha.ts のまま。基準額（定価）と「その場提示割引」はお客様に出さず、差し引いた額を基本買取額として出す）
  const basicAmount = price.lines.filter((l) => l.base || l.label === 'その場提示割引').reduce((s, l) => s + l.amount, 0);
  const dedLines = price.lines.filter((l) => !l.base && l.label !== 'その場提示割引');
  // 別途査定（水没・火災・エンジン欠品など）のときは、価格表から出した金額を買取額として見せない（車両確認後にお見積り）
  const needsAssessment = price.blocked;
  const offerText = needsAssessment ? '別途査定' : price.offer <= 0 ? '¥0（無料引取り）' : formatYen(price.offer);
  const receive = Math.max(0, price.offer) + refund.total;
  const receiveText = needsAssessment ? '車両確認後に確定' : formatYen(receive);
  const applyLabel = needsAssessment ? '別途査定を申し込む' : 'この金額で買取を申し込む';
  const conditions: [string, string][] = [
    ['メーカー', maker],
    ['車名', model.trim() || '未入力'],
    ['初度登録', `${year}年`],
    ['ボディ', body || '未選択'],
    ['色', color.trim() || '未入力'],
    ['都道府県', `${pref}${sideNeeded ? `（${side}）` : ''}`],
    ['排気量区分', DISP_CLASSES[dispIdx]],
    ['車両重量', WEIGHT_CLASSES[weightIdx]],
    ['走行距離', mileage || '未選択'],
    ['自走・損傷', RUN_LABELS[run] ?? run],
    ['鍵', KEY_LABELS[keyState] ?? keyState],
    ['車検残り', shaken > 0 ? `約${shaken}ヶ月` : '車検切れ'],
    ['修復歴', REP_LABELS[rep] ?? '未選択'],
    ['欠品・不足', missing.length ? MISSING_ITEMS.filter((m) => missing.includes(m.value)).map((m) => m.label).join('、') : 'なし'],
    ['名義', OWNER_LABELS[owner] ?? owner],
    ['抹消区分', MATSU_LABELS[matsu] ?? matsu],
  ];

  function toggleMissing(v: string) {
    setMissing((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (stale) { setError(STALE_MSG); return; }
    if (!name.trim()) { setError('お名前を入力してください。'); return; }
    if (!phone.trim()) { setError('電話番号を入力してください。'); return; }
    if (!/^[0-9０-９+\-－ー()（）\s]{10,}$/.test(phone.trim())) { setError('電話番号をご確認ください（例：09012345678）。'); return; }
    if (!agree) { setError('個人情報の取り扱いに同意のうえ、お申し込みください。'); return; }
    setSubmitting(true);
    try {
      const res = await fetch('/api/haisha', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          maker, model, year, body, color,
          pref, side: sideNeeded ? side : undefined, dispIdx, weightIdx, mileage,
          run, key: keyState, shakenMonths: shaken, rep, missing, owner, matsu,
          name, phone, email: email.trim() || undefined, preferredDate: date, notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '送信に失敗しました');
      setDone(toReceipt(data));
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : '送信に失敗しました');
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="card p-6 text-center">
        <CheckCircle2 className="mx-auto mb-2 h-10 w-10 text-emerald-500" />
        <h3 className="text-lg font-black text-navy-800">廃車買取のお申し込みを受け付けました</h3>
        <p className="mt-1 text-sm text-slate-500">
          担当より無料引取り・正式金額・必要書類をご案内します（通常1〜2営業日）。
          ご連絡先：{phone}{email ? ` / ${email}` : ''}
        </p>
        <ReceiptNotice receipt={done} email={email} phone={phone} memberHref="/dashboard/haisha" />
      </div>
    );
  }

  return (
    <div className="card p-5 sm:p-6">
      <div className="mb-1 flex items-center gap-2">
        <Calculator className="h-5 w-5 text-navy-500" />
        <h2 className="text-lg font-black text-navy-800">その場提示 買取シミュレーション</h2>
      </div>
      <p className="mb-4 text-sm text-slate-500">
        全国買取価格表（都道府県 × 排気量）をもとに「その場提示額」を表示します。還付金は買取価格とは別枠で概算します。
        <span className="mt-1 block text-xs text-slate-400"><span className="text-red-600">*</span> は必須です。車検証をお手元にご用意いただくと正確に選べます。</span>
      </p>

      {/* 1. 車両 */}
      <Section n={1} title="車両情報">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="メーカー" required>
            <select className="input" value={maker} required onChange={(e) => changeMaker(e.target.value)}>
              <option value="">選択してください</option>
              {HAISHA_MAKERS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </Field>
          <Field label="車名">
            {hasModelChoices && (
              <select className="input" aria-label="車名を選ぶ" value={modelFree ? FREE_MODEL : model}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === FREE_MODEL) { setModelFree(true); setModel(''); } else { setModelFree(false); setModel(v); }
                }}>
                <option value="">選択してください（人気の順）</option>
                {modelGroups.map((g, gi) => (g.label
                  ? <optgroup key={g.label} label={g.label}>{g.options.map((o) => <option key={o} value={o}>{o}</option>)}</optgroup>
                  : g.options.map((o) => <option key={`${gi}-${o}`} value={o}>{o}</option>)))}
                <option value={FREE_MODEL}>その他（自由入力）</option>
              </select>
            )}
            {freeInput && (
              <input className={`input ${hasModelChoices ? 'mt-2' : ''}`} aria-label="車名を入力" value={model} onChange={(e) => setModel(e.target.value)}
                autoComplete="off" disabled={!maker}
                placeholder={!maker ? '先にメーカーを選んでください' : maker === 'その他' ? '例：いすゞ エルフ（メーカー名も）' : '車名を入力（例：アクア）'} />
            )}
            {hasModelChoices && modelFree && (
              <button type="button" className="mt-1 text-xs font-bold text-navy-600 underline" onClick={() => { setModelFree(false); setModel(''); }}>
                候補から選ぶ
              </button>
            )}
          </Field>
          <Field label="初度登録(年)" required>
            <select className="input" value={year} required onChange={(e) => setYear(e.target.value ? Number(e.target.value) : '')}>
              <option value="">選択してください</option>
              {YEARS.map((y) => <option key={y} value={y}>{y}年</option>)}
            </select>
          </Field>
          <Field label="ボディ">
            <select className="input" value={body} onChange={(e) => setBody(e.target.value)}>
              <option value="">選択してください</option>
              {['軽', '乗用', 'SUV・RV', 'ミニバン・1BOX', 'トラック・商用'].map((b) => <option key={b}>{b}</option>)}
            </select>
          </Field>
          <Field label="色"><input className="input" value={color} onChange={(e) => setColor(e.target.value)} placeholder="例：ホワイト" /></Field>
        </div>
      </Section>

      {/* 2. エリア・排気量 */}
      <Section n={2} title="エリア・排気量">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="都道府県" required>
            <select className="input" value={pref} required onChange={(e) => setPref(e.target.value)}>
              <option value="">選択してください</option>
              {PREF_ORDER.map((p) => (
                <option key={p} value={p}>
                  {p}{PREF_NOTE[p] ? `（${PREF_NOTE[p]}）` : ''}{OUT_OF_TABLE.includes(p) ? '（対象外）' : ''}
                </option>
              ))}
            </select>
          </Field>
          {sideNeeded && (
            <Field label="地域" required>
              <select className="input" value={side} required onChange={(e) => setSide(e.target.value)}>
                <option value="">選択してください</option>
                <option value="太平洋側">太平洋側</option>
                <option value="日本海側">日本海側</option>
              </select>
            </Field>
          )}
          <Field label="排気量区分" required>
            <select className="input" value={dispIdx === UNSET ? '' : dispIdx} required onChange={(e) => setDispIdx(e.target.value === '' ? UNSET : Number(e.target.value))}>
              <option value="">選択してください</option>
              {DISP_CLASSES.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </Field>
          <Field label="車両重量（車検証）" required>
            <select className="input" value={weightIdx === UNSET ? '' : weightIdx} required onChange={(e) => setWeightIdx(e.target.value === '' ? UNSET : Number(e.target.value))}>
              <option value="">選択してください</option>
              {WEIGHT_CLASSES.map((w, i) => <option key={w} value={i}>{w}</option>)}
            </select>
          </Field>
          <Field label="走行距離">
            <select className="input" value={mileage} onChange={(e) => setMileage(e.target.value)}>
              <option value="">選択してください</option>
              {MILEAGE_OPTIONS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </Field>
        </div>
      </Section>

      {/* 3. 状態 */}
      <Section n={3} title="車両の状態（詳しく）">
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="自走・損傷" required>
            <select className="input" value={run} required onChange={(e) => setRun(e.target.value)}>
              <option value="">選択してください</option>
              {Object.entries(RUN_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="鍵" required>
            <select className="input" value={keyState} required onChange={(e) => setKeyState(e.target.value)}>
              <option value="">選択してください</option>
              {Object.entries(KEY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="車検残り" required>
            <select className="input" value={shaken === UNSET ? '' : shaken} required onChange={(e) => setShaken(e.target.value === '' ? UNSET : Number(e.target.value))}>
              <option value="">選択してください</option>
              <option value={0}>車検切れ</option>
              {[3, 6, 9, 12, 15, 18, 21, 24].map((m) => <option key={m} value={m}>約{m}ヶ月</option>)}
            </select>
          </Field>
          <Field label="修復歴">
            <select className="input" value={rep} onChange={(e) => setRep(e.target.value)}>
              <option value="">選択してください</option>
              {Object.entries(REP_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
        </div>
        <p className="mt-3 mb-2 text-xs text-slate-500">欠品・不足（複数選択可）— 減額または引取不可の対象になります</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {MISSING_ITEMS.map((m) => {
            const on = missing.includes(m.value);
            return (
              <label key={m.value} className={`flex cursor-pointer items-center gap-2 rounded-xl border-2 px-3 py-2.5 text-sm ${on ? 'border-navy-500 bg-navy-50' : 'border-slate-200'}`}>
                <input type="checkbox" checked={on} onChange={() => toggleMissing(m.value)} className="h-4 w-4 accent-navy-600" />
                {m.label}
              </label>
            );
          })}
        </div>
      </Section>

      {/* 4. 名義・抹消 */}
      <Section n={4} title="名義・抹消">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="車検証の名義" required>
            <select className="input" value={owner} required onChange={(e) => setOwner(e.target.value)}>
              <option value="">選択してください</option>
              {Object.entries(OWNER_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="抹消区分" required>
            <select className="input" value={matsu} required onChange={(e) => setMatsu(e.target.value)}>
              <option value="">選択してください</option>
              {Object.entries(MATSU_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
        </div>
      </Section>

      {presentError && requiredMissing.length > 0 && (
        <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-600">
          未選択の項目があります：{requiredMissing.join('、')}
        </p>
      )}
      <button type="button" onClick={present} className="btn-primary mt-5 flex w-full items-center justify-center gap-2 py-3">
        <Calculator className="h-4 w-4" /> その場で金額を提示する
      </button>

      {/* 入力が変わった：古い結果は取り消し、申込はできない */}
      {stale && (
        <div role="status" className="mt-5 space-y-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
          <p className="flex items-start gap-1.5 font-bold">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" /> 入力が変わりました。再度金額を提示してください。
          </p>
          <p className="text-xs">前回の金額は変更後の入力には当てはまらないため、表示を取り消しました。</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={present} className="btn-primary flex items-center justify-center gap-1.5 py-2.5">
              <RotateCcw className="h-4 w-4" /> 再度金額を提示する
            </button>
            <button type="button" disabled aria-disabled="true" className="btn-gold flex cursor-not-allowed items-center justify-center gap-1.5 py-2.5 opacity-50">
              {applyLabel} <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ポップアップを閉じた後も残る結果の要約（再表示・申込の導線） */}
      {shown && !stale && (
        <div className="mt-5 overflow-hidden rounded-2xl border-2 border-navy-500">
          <div className="bg-navy-50 px-4 py-3 text-sm font-bold text-navy-700">
            🧾 その場提示の結果 — {pref}{sideNeeded ? ` ${side}` : ''} / {DISP_CLASSES[dispIdx]}
          </div>
          <div className="space-y-3 px-4 py-3">
            {price.outOfTable ? (
              <p className="text-sm text-red-700">
                <AlertTriangle className="mb-1 inline h-4 w-4" /> <b>{pref}は全国買取価格表の対象外</b>です。個別にお見積りします（対応不可の場合あり）。
              </p>
            ) : (
              <div className="grid gap-2 text-sm tabular-nums sm:grid-cols-3">
                <SummaryBox label="その場提示 買取額" value={offerText} strong />
                <SummaryBox label="還付金（別枠・概算）" value={formatYen(refund.total)} />
                <SummaryBox label="お受取り目安" value={receiveText} />
              </div>
            )}
            {!price.outOfTable && needsAssessment && (
              <p className="text-xs text-red-700">
                <AlertTriangle className="mb-0.5 inline h-3.5 w-3.5" /> {price.warnings.join('／')}。価格表の金額は使えないため、お車を確認してお見積りします（引取りできない場合があります）。
              </p>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => setModalOpen(true)} className="btn-outline flex items-center justify-center gap-1.5 py-2.5">
                <Eye className="h-4 w-4" /> 内訳の詳細を見る
              </button>
              {!price.outOfTable && !showForm && (
                <button type="button" onClick={openForm} className="btn-gold flex items-center justify-center gap-1.5 py-2.5">
                  {applyLabel} <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 査定結果のポップアップ（内訳の詳細） */}
      {modalOpen && shown && !stale && (
        <QuoteModal onClose={() => setModalOpen(false)}
          footer={!price.outOfTable ? (
            <button type="button" onClick={openForm} className="btn-gold flex w-full items-center justify-center gap-1.5 py-3">
              {needsAssessment ? '別途査定を申し込む（お車を確認してお見積り）' : 'この金額で買取を申し込む（無料引取り手配）'} <ArrowRight className="h-4 w-4" />
            </button>
          ) : undefined}>
          {/* 入力条件の要約 */}
          <div className="rounded-2xl border border-slate-200 p-4">
            <p className="mb-2 text-sm font-bold text-navy-700">入力条件</p>
            <dl className="grid grid-cols-1 gap-x-4 text-sm sm:grid-cols-2">
              {conditions.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-t border-dashed border-slate-100 py-1.5">
                  <dt className="flex-none text-slate-500">{k}</dt>
                  <dd className="text-right font-bold text-navy-800">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          {price.outOfTable ? (
            <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-4 text-sm text-red-700">
              <AlertTriangle className="mb-1 inline h-4 w-4" /> <b>{pref}は全国買取価格表の対象外</b>です。個別にお見積りします（対応不可の場合あり）。
            </div>
          ) : (
            <>
              {/* 買取額の内訳（基準額（定価）と「その場提示割引」はお客様に出さず、差引後を基本買取額として表示。状態・欠品の減額は明示） */}
              <div className="overflow-hidden rounded-2xl border-2 border-navy-500">
                <div className="bg-navy-50 px-4 py-3 text-sm font-bold text-navy-700">
                  🧾 その場提示 買取額（内訳） — {pref}{sideNeeded ? ` ${side}` : ''} / {DISP_CLASSES[dispIdx]}
                </div>
                <div className="px-4 py-3">
                  <div className="flex justify-between py-1.5 text-sm tabular-nums">
                    <span>基本買取額（{pref} / {DISP_CLASSES[dispIdx]}）</span>
                    <span>{formatYen(basicAmount)}</span>
                  </div>
                  {dedLines.map((l, i) => (
                    <div key={i} className="flex justify-between border-t border-slate-100 py-1.5 text-sm tabular-nums">
                      <span>{l.label}</span>
                      <span className={l.amount < 0 ? 'text-red-600' : 'text-emerald-600'}>
                        {l.amount < 0 ? '−' : ''}{formatYen(Math.abs(l.amount))}
                      </span>
                    </div>
                  ))}
                  {dedLines.length === 0 && (
                    <div className="border-t border-slate-100 py-1.5 text-xs text-slate-500">状態・欠品による減額はありません</div>
                  )}
                  <div className="mt-1 flex items-center justify-between border-t-2 border-navy-500 pt-2.5">
                    <span className="font-black">その場提示 買取額</span>
                    <span className="text-2xl font-black text-accent-600 tabular-nums">{offerText}</span>
                  </div>
                  {needsAssessment && (
                    <p className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">
                      上の内訳は価格表から出した参考で、このお車には使えません。お車を確認してお見積りします（引取りできない場合があります）。
                    </p>
                  )}
                </div>
              </div>

              {/* 還付金（別枠） */}
              <div className="overflow-hidden rounded-2xl border-2 border-gold-400">
                <div className="flex justify-between bg-gold-100 px-4 py-3 text-sm font-bold text-gold-600">
                  <span>💴 還付金（買取価格とは別にお戻し）</span>
                  <span>{formatYen(refund.total)}</span>
                </div>
                <div className="px-4 py-3 text-sm tabular-nums">
                  <RefundRow label="自動車税（種別割）" note={dispIdx === 0 ? '軽は還付なし' : `残${refund.taxRemain}ヶ月`} val={refund.jidosha} />
                  <RefundRow label="自動車重量税" note={refund.eikyu ? `車検残${refund.shakenMonths}ヶ月` : '一時抹消は対象外'} val={refund.juryo} />
                  <RefundRow label="自賠責保険" note={`残${refund.shakenMonths}ヶ月`} val={refund.jibai} />
                  <div className="mt-1 flex justify-between border-t-2 border-gold-400 pt-2.5 font-black">
                    <span>還付金 合計（概算）</span>
                    <span className="text-gold-600">{formatYen(refund.total)}</span>
                  </div>
                  <p className="mt-2 rounded-lg bg-navy-50 p-2 text-xs text-navy-700">
                    <Info className="mr-1 inline h-3.5 w-3.5" />
                    {needsAssessment
                      ? <>買取額は<b>別途査定</b>です。還付金（概算 <b>{formatYen(refund.total)}</b>）は買取額とは別にお戻しします。</>
                      : <>買取額 <b>{price.offer <= 0 ? '¥0' : formatYen(price.offer)}</b> ＋ 還付金 <b>{formatYen(refund.total)}</b> ＝ <b>お受取り目安 {formatYen(receive)}</b></>}
                  </p>
                </div>
              </div>

              {/* フラグ */}
              {(price.warnings.length > 0 || owner === 'lien' || owner === 'deceased' || PREF_NOTE[pref]) && (
                <div className="space-y-2">
                  {owner === 'lien' && <Flag kind="warn">所有権留保 → 別途手続き。所有権解除書類（完済証明・譲渡証明・信販/ディーラーの印鑑証明）が必要です。</Flag>}
                  {owner === 'deceased' && <Flag kind="warn">相続（名義人死亡）→ 別途請求。戸籍一式・相続人の委任等が必要で、相続手続き代行費を別途申し受けます。</Flag>}
                  {price.warnings.map((w, i) => <Flag key={i} kind="stop">{w}</Flag>)}
                  {PREF_NOTE[pref] && <Flag kind="warn">{pref}は「{PREF_NOTE[pref]}」。エリアにより対応不可・減額の場合があります。</Flag>}
                </div>
              )}

              {/* 必要書類 */}
              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="mb-2 flex items-center gap-1.5 text-sm font-bold text-navy-700">
                  <FileText className="h-4 w-4" /> 必要書類（{OWNER_LABELS[owner]}）
                </p>
                <div className="space-y-0">
                  {docs.map((d, i) => (
                    <div key={i} className="flex items-center gap-2 border-t border-dashed border-slate-100 py-1.5 text-sm first:border-t-0">
                      <FileText className="h-3.5 w-3.5 flex-none text-navy-400" />
                      <span>{d.label}</span>
                      <span className={`ml-auto flex-none rounded px-2 py-0.5 text-[10px] font-bold ${d.required ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-700'}`}>
                        {d.required ? '必須' : '条件付'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <p className="rounded-lg bg-navy-50 p-2 text-xs text-navy-700">
                <Info className="mr-1 inline h-3.5 w-3.5" />
                廃車は<b>排気量・地域</b>で算定するため、走行距離は金額に影響しません{mileage && `（${mileage}）`}。
              </p>
            </>
          )}
        </QuoteModal>
      )}

      {/* 申込フォーム */}
      {shown && showForm && (
        <form ref={formRef} onSubmit={submit} className="mt-5 scroll-mt-24 space-y-4 border-t border-slate-100 pt-5">
          <h3 className="font-bold text-slate-700">廃車買取のお申し込み</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="お名前" required><input className="input" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="例：山田 太郎" /></Field>
            <Field label="電話番号" required><input className="input" required type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="例：09012345678（ハイフンなし）" /></Field>
            <Field label="メールアドレス（任意）"><input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="例：taro@example.com" /></Field>
            <Field label="希望引取日（任意）"><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          </div>
          <Field label="備考（引取場所の詳細・ご要望など・任意）">
            <textarea rows={2} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="例：自宅駐車場、平日午前希望 など" />
          </Field>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-navy-600" checked={agree} onChange={(e) => setAgree(e.target.checked)} required />
            <span>
              <a href="/privacy" target="_blank" rel="noreferrer" className="font-bold text-navy-600 underline">個人情報の取り扱い</a>
              に同意して申し込みます<span className="text-red-600"> *</span>
            </span>
          </label>
          {stale && <p className="rounded-lg bg-amber-50 p-3 text-sm font-bold text-amber-800">{STALE_MSG}</p>}
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={submitting || stale || !agree} className="btn-primary flex w-full items-center justify-center gap-2 py-3 disabled:opacity-60">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? '送信中…' : 'この内容で申し込む'}
          </button>
        </form>
      )}
    </div>
  );
}

function QuoteModal({ onClose, footer, children }: { onClose: () => void; footer?: React.ReactNode; children: React.ReactNode }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={onClose}
      role="dialog" aria-modal="true" aria-labelledby="haisha-quote-title" data-haisha-quote-modal>
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-none items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h3 id="haisha-quote-title" className="flex items-center gap-1.5 text-base font-black text-navy-800">
            <Calculator className="h-5 w-5 text-navy-500" /> その場提示 買取額の内訳
          </h3>
          <button ref={closeRef} type="button" onClick={onClose} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100" aria-label="閉じる">
            <XIcon className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">{children}</div>
        <div className="flex-none space-y-2 border-t border-slate-100 px-4 py-3">
          {footer}
          <button type="button" onClick={onClose} className="btn-outline w-full py-2.5">閉じる</button>
        </div>
      </div>
    </div>
  );
}
function SummaryBox({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`rounded-xl p-3 ${strong ? 'bg-accent-50' : 'bg-slate-50'}`}>
      <p className="text-[11px] font-bold text-slate-500">{label}</p>
      <p className={`font-black ${strong ? 'text-xl text-accent-600' : 'text-lg text-navy-800'}`}>{value}</p>
    </div>
  );
}
function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="mt-5">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-navy-700">
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-navy-700 text-[11px] text-white">{n}</span>
        {title}
      </p>
      {children}
    </div>
  );
}
function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  // label で入力欄を包み、読み上げでも項目名と結びつくようにする
  return (
    <div>
      <label className="block">
        <span className="label">{label}{required && <span className="text-red-600"> *</span>}</span>
        {children}
      </label>
    </div>
  );
}
function RefundRow({ label, note, val }: { label: string; note: string; val: number }) {
  return (
    <div className="flex justify-between border-t border-slate-100 py-1.5 first:border-t-0">
      <span>{label} <span className="text-xs text-slate-400">{note}</span></span>
      <span>{val > 0 ? formatYen(val) : '—'}</span>
    </div>
  );
}
function Flag({ kind, children }: { kind: 'warn' | 'stop' | 'info'; children: React.ReactNode }) {
  const cls = kind === 'stop' ? 'bg-red-50 text-red-700 border-red-200'
    : kind === 'warn' ? 'bg-amber-50 text-amber-700 border-amber-200'
    : 'bg-navy-50 text-navy-700 border-navy-100';
  const Icon = kind === 'info' ? Info : AlertTriangle;
  return (
    <div className={`flex items-start gap-2 rounded-xl border p-2.5 text-xs ${cls}`}>
      <Icon className="mt-0.5 h-3.5 w-3.5 flex-none" /><span>{children}</span>
    </div>
  );
}
