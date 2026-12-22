'use client';

// 査定ページの「入力が難しい方は、チャットで1つずつ答える」。
//   ・入力欄のすぐ下のボタン（inline）と、画面下の固定ボタン（fixed）の2か所から開く
//   ・車種 → 年式 → 走行距離 → 写真 → 連絡先 → 確認 の順に1問ずつ聞き、既存の正式査定（POST /api/appraisal）につなぐ
//   ・電話は小さく「電話で相談」として残す（番号・リンク先は lib/contact.ts のまま）
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { ReceiptNotice } from '@/components/ReceiptNotice';
import { toReceipt, type Receipt } from '@/lib/receipt';
import { MessageCircle, X, ArrowLeft, ArrowRight, ImagePlus, Loader2, CheckCircle2, Pencil, Phone } from 'lucide-react';
import { DOMESTIC_MAKERS, IMPORT_MAKERS, OTHER_MAKER, POPULAR_MAKERS, modelChoices, normalizeSearch } from '@/lib/car-catalog';
import { MILEAGE_OPTIONS } from '@/lib/mileage';
import { PHONE_TEL, PHONE_DISPLAY, PHONE_HOURS } from '@/lib/contact';
import {
  CHAT_MAX_PHOTOS, CHAT_QUESTIONS, CHAT_STEPS, EMPTY_ANSWERS, buildAppraisalBody, checkStep, mileageLabel,
  nextStep, prevStep, stepNumber, summarize, type ChatAnswers, type ChatStep,
} from '@/lib/chat-appraisal';

export const CHAT_CTA_LABEL = '入力が難しい方は、チャットで1つずつ答える';
const OPEN_EVENT = 'buymo:open-valuation-chat';
const STORE_KEY = 'buymo_valuation_chat_v1';
const POPULAR: readonly string[] = POPULAR_MAKERS;
const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: CURRENT_YEAR + 1 - 1980 + 1 }, (_, i) => CURRENT_YEAR + 1 - i);

function wareki(y: number): string {
  if (y >= 2019) { const n = y - 2018; return `令和${n === 1 ? '元' : n}年`; }
  if (y >= 1989) { const n = y - 1988; return `平成${n === 1 ? '元' : n}年`; }
  const n = y - 1925; return `昭和${n === 1 ? '元' : n}年`;
}

/** 電話は副次的な導線として小さく出す */
export function SmallPhoneLink({ className = '' }: { className?: string }) {
  return (
    <a href={PHONE_TEL} className={`inline-flex items-center gap-1 text-xs font-bold text-slate-500 underline-offset-2 hover:text-navy-700 hover:underline ${className}`}
      aria-label={`電話で相談（${PHONE_DISPLAY}・${PHONE_HOURS}）`}>
      <Phone className="h-3.5 w-3.5" aria-hidden /> 電話で相談<span className="font-normal tabular-nums">（{PHONE_DISPLAY}）</span>
    </a>
  );
}

type Seed = { maker?: string; model?: string; mileageKm?: number | '' };

export function ValuationChatHelp({ seed }: { seed?: Seed }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const inlineRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setMounted(true); }, []);

  // 画面下の固定ボタン（ValuationChatBar）から開く
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  const openChat = () => setOpen(true);
  const closeChat = useCallback(() => setOpen(false), []);

  return (
    <>
      <div ref={inlineRef} className="rounded-xl border-2 border-navy-200 bg-navy-50/60 p-3">
        <button type="button" onClick={openChat} data-chat-cta="inline"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy-600 px-4 py-3 text-center text-[15px] font-black leading-snug text-white shadow-sm transition hover:bg-navy-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-navy-300">
          <MessageCircle className="h-5 w-5 shrink-0" aria-hidden />
          {CHAT_CTA_LABEL}
        </button>
        <p className="mt-1.5 text-center text-xs text-slate-500">車種 → 年式 → 走行距離 → 写真 → 連絡先の順に、1つずつお聞きします。</p>
        <p className="mt-1 text-center"><SmallPhoneLink /></p>
      </div>

      {mounted && createPortal(
        <>
          {open && <ChatDialog seed={seed} onClose={closeChat} />}
        </>,
        document.body,
      )}
    </>
  );
}

/**
 * 画面下の固定ボタン。ページ本文の最後に置き、position: sticky で画面下に留める。
 * 本文の終わりで止まるので、フッターには重ならない。
 *   ・スマホ：下部メニュー（電話・LINE・ナビ）のすぐ上（高さは --bottom-nav-h）、右のサポートチャットのボタンを避けた幅
 *   ・入力欄すぐ下のボタンが見えている間と、査定ボタンに重なる位置では隠す
 */
export function ValuationChatBar() {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    let raf = 0;
    const GAP = 8;
    const hit = (a: DOMRect, b: DOMRect) =>
      b.width > 0 && b.height > 0 && a.left < b.right + GAP && b.left < a.right + GAP && a.top < b.bottom + GAP && b.top < a.bottom + GAP;
    const update = () => {
      raf = 0;
      const bar = ref.current?.getBoundingClientRect();
      const vh = window.innerHeight;
      const inl = document.querySelector('[data-chat-cta="inline"]')?.getBoundingClientRect();
      if (!bar || (inl && inl.bottom > 0 && inl.top < vh)) { setShow(false); return; }
      const blockers = [
        document.querySelector('[data-valuation-submit]'),
        document.querySelector('button[aria-label="サポートチャットを開く"]'),
        document.querySelector('[data-bottom-nav]'),
      ];
      setShow(!blockers.some((el) => el && hit(bar, el.getBoundingClientRect())));
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    const t = window.setInterval(schedule, 1000); // 査定結果の表示などでページの高さが変わったとき用
    return () => { window.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule); window.clearInterval(t); if (raf) cancelAnimationFrame(raf); };
  }, []);
  return (
    <div ref={ref} data-chat-cta-bar={show ? 'shown' : 'hidden'} aria-hidden={!show}
      className={`sticky bottom-[calc(var(--bottom-nav-h,7.25rem)+0.75rem)] z-30 mr-[4.5rem] transition-opacity duration-150 sm:bottom-[calc(1.5rem+env(safe-area-inset-bottom))] md:mr-0 ${show ? 'opacity-100' : 'pointer-events-none invisible opacity-0'}`}>
      <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))} data-chat-cta="fixed" tabIndex={show ? 0 : -1}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-navy-600 px-3 py-2.5 text-center text-[13px] font-black leading-tight text-white shadow-lg ring-2 ring-white transition hover:bg-navy-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-navy-300 sm:text-sm">
        <MessageCircle className="h-5 w-5 shrink-0" aria-hidden />
        {CHAT_CTA_LABEL}
      </button>
    </div>
  );
}

function loadStored(): { answers: ChatAnswers; done: boolean; receipt: Receipt | null } | null {
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { answers?: Partial<ChatAnswers>; done?: boolean; receipt?: unknown };
    return { answers: { ...EMPTY_ANSWERS, ...(v.answers ?? {}), photos: Array.isArray(v.answers?.photos) ? v.answers!.photos : [] }, done: !!v.done, receipt: v.receipt ? toReceipt(v.receipt) : null };
  } catch { return null; }
}

function ChatDialog({ seed, onClose }: { seed?: Seed; onClose: () => void }) {
  const [answers, setAnswers] = useState<ChatAnswers>(() => {
    const stored = typeof window !== 'undefined' ? loadStored() : null;
    if (stored) return stored.answers;
    return {
      ...EMPTY_ANSWERS,
      maker: seed?.maker ?? '',
      model: seed?.model ?? '',
      mileageKm: typeof seed?.mileageKm === 'number' && MILEAGE_OPTIONS.some((o) => o.value === seed.mileageKm) ? seed.mileageKm : null,
    };
  });
  const [step, setStep] = useState<ChatStep>('car');
  const [returnToConfirm, setReturnToConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<boolean>(() => (typeof window !== 'undefined' ? loadStored()?.done ?? false : false));
  const [receipt, setReceipt] = useState<Receipt | null>(() => (typeof window !== 'undefined' ? loadStored()?.receipt ?? null : null));
  const submittingRef = useRef(false);
  const sidRef = useRef(Math.random().toString(36).slice(2, 12));
  const headingRef = useRef<HTMLElement | null>(null);
  const setHeading = (el: HTMLElement | null) => { headingRef.current = el; };
  const [learnedModels, setLearnedModels] = useState<string[]>([]);
  // 車名で「分からない／その他」を選んだとき（自由入力）。一覧にない車名が入っていれば最初からこちら
  const [modelOther, setModelOther] = useState(() => !!answers.model.trim() && !modelChoices(answers.maker).includes(answers.model.trim()));
  const [modelFilter, setModelFilter] = useState('');

  // 回答は同じタブの中だけ保持（閉じても・再読み込みしても続きから）
  useEffect(() => {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify({ answers, done, receipt })); } catch { /* 保存できなくても続ける */ }
  }, [answers, done, receipt]);

  // 開いている間は背面のスクロールを止め、Esc で閉じる
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  useEffect(() => { headingRef.current?.focus(); }, [step, done]);

  // 車名の一覧：車種カタログ（lib/car-catalog.ts・人気の順）をすぐ出し、DB・実出品から学習した車名があれば後ろに足す（査定ページと同じ）
  useEffect(() => {
    setLearnedModels([]);
    if (!answers.maker || answers.maker === OTHER_MAKER) return;
    let alive = true;
    fetch(`/api/models?maker=${encodeURIComponent(answers.maker)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { models?: string[] } | null) => { if (alive && Array.isArray(d?.models)) setLearnedModels(d!.models!.slice(0, 200)); })
      .catch(() => {});
    return () => { alive = false; };
  }, [answers.maker]);
  const modelOptions = modelChoices(answers.maker, learnedModels);

  const set = useCallback((patch: Partial<ChatAnswers>) => { setError(null); setAnswers((a) => ({ ...a, ...patch })); }, []);

  // メーカーを変えたら、前のメーカーの車名は消す（同じメーカーを押し直したときはそのまま）
  function pickMaker(maker: string) {
    if (maker === answers.maker) return;
    setModelOther(false);
    setModelFilter('');
    set({ maker, model: '' });
  }
  function pickModel(model: string) {
    setModelOther(false);
    set({ model: answers.model === model && !modelOther ? '' : model });
  }
  function pickOtherModel() {
    if (modelOther) return;
    setModelOther(true);
    set({ model: '' });
  }
  const filterKey = normalizeSearch(modelFilter);
  const shownModels = filterKey ? modelOptions.filter((m) => normalizeSearch(m).includes(filterKey)) : modelOptions;

  function goNext() {
    const err = checkStep(step, answers);
    if (err) { setError(err); return; }
    if (step === 'photos' && uploading > 0) { setError('写真の送信が終わるまでお待ちください。'); return; }
    setError(null);
    if (returnToConfirm) { setReturnToConfirm(false); setStep('confirm'); return; }
    setStep(nextStep(step));
  }
  function goBack() {
    setError(null);
    if (returnToConfirm) { setReturnToConfirm(false); setStep('confirm'); return; }
    const p = prevStep(step);
    if (p) setStep(p);
  }
  function edit(s: ChatStep) { setError(null); setReturnToConfirm(true); setStep(s); }

  async function onPickPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []).slice(0, Math.max(0, CHAT_MAX_PHOTOS - answers.photos.length - uploading));
    e.target.value = '';
    if (!files.length) return;
    setError(null);
    setUploading((n) => n + files.length);
    await Promise.all(files.map(async (file) => {
      try {
        const fd = new FormData();
        fd.set('file', file);
        fd.set('sid', sidRef.current);
        const res = await fetch('/api/appraisal/upload', { method: 'POST', body: fd });
        const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
        if (!res.ok || !data.url) throw new Error(data.error || '写真を送れませんでした。');
        setAnswers((a) => (a.photos.length >= CHAT_MAX_PHOTOS ? a : { ...a, photos: [...a.photos, { url: data.url!, caption: null }] }));
      } catch (err) {
        setError(err instanceof Error ? err.message : '写真を送れませんでした。');
      } finally {
        setUploading((n) => n - 1);
      }
    }));
  }

  async function submit() {
    if (submittingRef.current || done) return; // 二重送信を防ぐ
    const err = checkStep('confirm', answers);
    if (err) { setError(err); return; }
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/appraisal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildAppraisalBody(answers, new Date(), { pageUrl: window.location.href, referrer: document.referrer || undefined })),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || '送信できませんでした。');
      setReceipt(toReceipt(data)); setDone(true);
    } catch (e) {
      submittingRef.current = false; // 失敗したときだけ、もう一度押せるようにする
      setError(e instanceof Error ? e.message : '送信できませんでした。時間をおいてもう一度お試しください。');
    } finally {
      setSubmitting(false);
    }
  }

  function startOver() {
    try { sessionStorage.removeItem(STORE_KEY); } catch { /* noop */ }
    submittingRef.current = false;
    setAnswers(EMPTY_ANSWERS); setDone(false); setReceipt(null); setStep('car'); setReturnToConfirm(false); setError(null);
    setModelOther(false); setModelFilter('');
  }

  const n = stepNumber(step);
  const total = CHAT_STEPS.length;
  const answered = CHAT_STEPS.slice(0, step === 'confirm' ? total : CHAT_STEPS.indexOf(step));
  const summary = summarize(answers);

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-navy-900/50 sm:items-center sm:p-4" role="presentation"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="chat-appraisal-title" data-chat-dialog
        className="flex h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-2xl sm:h-[min(88dvh,46rem)] sm:max-w-lg sm:rounded-2xl">
        {/* ヘッダー */}
        <div className="flex items-center justify-between gap-2 bg-navy-600 px-4 py-3 pt-[calc(0.75rem+env(safe-area-inset-top))] text-white sm:pt-3">
          <div className="min-w-0">
            <p id="chat-appraisal-title" className="text-sm font-black">チャットで査定のお申し込み</p>
            <p className="text-[11px] text-white/80">{done ? '受付が完了しました' : step === 'confirm' ? '最後に内容を確認してください' : `質問 ${n} / ${total}`}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 text-white/90 hover:bg-white/10" aria-label="閉じる（入力した内容は残ります）">
            <X className="h-5 w-5" />
          </button>
        </div>
        {!done && (
          <div className="h-1 bg-navy-100" aria-hidden>
            <div className="h-1 bg-gold-500 transition-all" style={{ width: `${Math.round(((n - 1) / total) * 100)}%` }} />
          </div>
        )}

        {/* 会話 */}
        <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4" aria-live="polite">
          {done ? (
            <div className="rounded-2xl border border-emerald-200 bg-white p-5 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
              <h2 ref={setHeading} tabIndex={-1} className="mt-2 text-lg font-black text-navy-800 outline-none">お申し込みを受け付けました</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">いただいた内容をもとに、担当者がご連絡します（通常1〜2営業日）。</p>
              <ReceiptNotice receipt={receipt ?? toReceipt(null)} email={answers.email} phone={answers.phone} memberHref="/dashboard/appraisal" />
              <div className="mt-4 flex flex-col gap-2">
                <button type="button" onClick={onClose} className="btn-outline justify-center">閉じる</button>
                <button type="button" onClick={startOver} className="text-xs font-bold text-slate-400 hover:text-slate-600">別のお車を申し込む</button>
              </div>
            </div>
          ) : (
            <>
              {/* これまでの回答（チャットの履歴） */}
              {answered.map((s) => (
                <div key={s} className="space-y-1.5">
                  <Bubble who="staff">{CHAT_QUESTIONS[s].ask}</Bubble>
                  <div className="flex items-center justify-end gap-1.5">
                    <button type="button" onClick={() => edit(s)} className="text-[11px] font-bold text-slate-400 hover:text-navy-600">修正</button>
                    <Bubble who="me">{summary.find((x) => x.step === s)!.value}</Bubble>
                  </div>
                </div>
              ))}

              {step === 'confirm' ? (
                <div className="space-y-3">
                  <Bubble who="staff">
                    <span ref={setHeading} tabIndex={-1} className="outline-none">この内容でお申し込みします。よろしいですか？</span>
                  </Bubble>
                  <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white text-sm">
                    {summary.map((r) => (
                      <div key={r.step} className="flex items-start gap-3 px-4 py-2.5">
                        <dt className="w-16 shrink-0 text-xs font-bold text-slate-500">{r.label}</dt>
                        <dd className="min-w-0 flex-1 break-words font-bold text-slate-800">{r.value}</dd>
                        <button type="button" onClick={() => edit(r.step)} className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold text-navy-700 hover:bg-navy-50">
                          <Pencil className="h-3 w-3" aria-hidden /> 修正
                        </button>
                      </div>
                    ))}
                  </dl>
                  <p className="text-[11px] leading-relaxed text-slate-500">送信すると、担当者が内容を確認してご連絡します。査定は無料・キャンセルも無料です。</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <Bubble who="staff">
                    <span ref={setHeading} tabIndex={-1} className="block font-bold outline-none">{CHAT_QUESTIONS[step].ask}</span>
                    <span className="mt-1 block text-xs text-slate-500">{CHAT_QUESTIONS[step].help}</span>
                  </Bubble>
                  <div className="rounded-2xl border border-slate-200 bg-white p-3" data-chat-step={step}>
                    {step === 'car' && (
                      <div className="space-y-3">
                        <div>
                          <p className="label">メーカー</p>
                          <div className="grid grid-cols-4 gap-1.5">
                            {POPULAR.map((m) => (
                              <button type="button" key={m} onClick={() => pickMaker(m)}
                                aria-pressed={answers.maker === m}
                                className={`rounded-lg border-2 px-1 py-2 text-sm font-bold transition ${answers.maker === m ? 'border-navy-500 bg-navy-50 text-navy-700' : 'border-slate-200 text-slate-600 hover:border-slate-300'}`}>
                                {m}
                              </button>
                            ))}
                          </div>
                          <select className="input mt-2" aria-label="その他のメーカー" data-chat-maker-select
                            value={POPULAR.includes(answers.maker) ? '' : answers.maker}
                            onChange={(e) => e.target.value && pickMaker(e.target.value)}>
                            <option value="">{POPULAR.includes(answers.maker) ? 'その他のメーカーから選ぶ' : 'メーカーを選ぶ'}</option>
                            <optgroup label="国産">{DOMESTIC_MAKERS.filter((m) => !POPULAR.includes(m)).map((m) => <option key={m} value={m}>{m}</option>)}</optgroup>
                            <optgroup label="輸入車">{IMPORT_MAKERS.map((m) => <option key={m} value={m}>{m}</option>)}</optgroup>
                            <option value={OTHER_MAKER}>一覧にないメーカー</option>
                            {answers.maker && answers.maker !== OTHER_MAKER && !POPULAR.includes(answers.maker) && !DOMESTIC_MAKERS.includes(answers.maker) && !IMPORT_MAKERS.includes(answers.maker) && (
                              <option value={answers.maker}>{answers.maker}</option>
                            )}
                          </select>
                        </div>
                        {answers.maker && (
                          <div data-chat-models>
                            {modelOptions.length > 0 && (
                              <>
                                <p className="label" id="chat-model-label">{answers.maker}の車名（人気の順・分からなければ選ばなくて大丈夫です）</p>
                                {modelOptions.length > 12 && (
                                  <input type="search" className="input mb-2" value={modelFilter} onChange={(e) => setModelFilter(e.target.value)}
                                    placeholder="車名で絞り込む（例：プリウス）" aria-label="車名で絞り込む" autoComplete="off" />
                                )}
                                <div role="group" aria-labelledby="chat-model-label" data-chat-model-list
                                  className="grid max-h-[min(16rem,40dvh)] grid-cols-2 gap-1.5 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-slate-50 p-1.5 sm:grid-cols-3">
                                  {shownModels.map((m) => (
                                    <button type="button" key={m} onClick={() => pickModel(m)} aria-pressed={!modelOther && answers.model === m}
                                      className={`min-h-10 rounded-lg border-2 px-2 py-1.5 text-left text-[13px] font-bold leading-tight break-words transition ${!modelOther && answers.model === m ? 'border-navy-500 bg-navy-50 text-navy-700' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'}`}>
                                      {m}
                                    </button>
                                  ))}
                                  {shownModels.length === 0 && (
                                    <p className="col-span-full px-2 py-3 text-center text-xs text-slate-500">見つかりませんでした。下の「分からない／その他」から入力できます。</p>
                                  )}
                                </div>
                              </>
                            )}
                            {modelOptions.length > 0 && (
                              <button type="button" onClick={pickOtherModel} aria-pressed={modelOther} data-chat-model-other
                                className={`mt-2 w-full rounded-lg border-2 px-3 py-2 text-sm font-bold transition ${modelOther ? 'border-navy-500 bg-navy-50 text-navy-700' : 'border-dashed border-slate-300 bg-white text-slate-600 hover:border-slate-400'}`}>
                                分からない／その他（一覧にない）
                              </button>
                            )}
                            {(modelOther || modelOptions.length === 0) && (
                              <div className="mt-2">
                                <label className="label" htmlFor="chat-model">
                                  {answers.maker === OTHER_MAKER ? 'メーカー名・車名（分かる範囲で。空欄でも大丈夫です）' : '車名（分からなければ空欄で大丈夫です）'}
                                </label>
                                <input id="chat-model" className="input" value={answers.model} maxLength={80} autoComplete="off"
                                  onChange={(e) => set({ model: e.target.value })} placeholder={answers.maker === OTHER_MAKER ? '例）○○ ○○' : '例）車検証の「車名」の欄'} />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {step === 'year' && (
                      <div className="space-y-2">
                        <label className="label" htmlFor="chat-year">年式</label>
                        <select id="chat-year" className="input" value={answers.yearUnknown || answers.year == null ? '' : answers.year}
                          onChange={(e) => set({ year: e.target.value ? Number(e.target.value) : null, yearUnknown: false })}>
                          <option value="">選んでください</option>
                          {YEARS.map((y) => <option key={y} value={y}>{y}年（{wareki(y)}）</option>)}
                        </select>
                        <UnknownButton active={answers.yearUnknown} onClick={() => set({ yearUnknown: !answers.yearUnknown, year: null })} />
                      </div>
                    )}

                    {step === 'mileage' && (
                      <div className="space-y-2">
                        <label className="label" htmlFor="chat-mileage">走行距離</label>
                        <select id="chat-mileage" className="input" value={answers.mileageUnknown || answers.mileageKm == null ? '' : answers.mileageKm}
                          onChange={(e) => set({ mileageKm: e.target.value ? Number(e.target.value) : null, mileageUnknown: false })}>
                          <option value="">選んでください</option>
                          {MILEAGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                        {answers.mileageKm != null && !answers.mileageUnknown && <p className="text-xs text-slate-500">選択中：{mileageLabel(answers.mileageKm)}</p>}
                        <UnknownButton active={answers.mileageUnknown} onClick={() => set({ mileageUnknown: !answers.mileageUnknown, mileageKm: null })} />
                      </div>
                    )}

                    {step === 'photos' && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-4 gap-2">
                          {answers.photos.map((p, i) => (
                            <div key={p.url} className="relative aspect-square overflow-hidden rounded-lg border border-slate-200">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={p.url} alt={`写真${i + 1}`} className="h-full w-full object-cover" />
                              <button type="button" onClick={() => set({ photos: answers.photos.filter((x) => x.url !== p.url) })}
                                className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-1 text-white" aria-label={`写真${i + 1}を取り消す`}>
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                          {Array.from({ length: uploading }).map((_, i) => (
                            <div key={`u${i}`} className="grid aspect-square place-items-center rounded-lg border border-slate-200 bg-slate-50"><Loader2 className="h-5 w-5 animate-spin text-navy-400" /></div>
                          ))}
                        </div>
                        {answers.photos.length + uploading < CHAT_MAX_PHOTOS && (
                          <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-navy-300 bg-navy-50/50 px-3 py-3 text-sm font-black text-navy-700 hover:bg-navy-50">
                            <ImagePlus className="h-5 w-5" aria-hidden /> 写真を選ぶ・撮る
                            <input type="file" accept="image/*" multiple className="sr-only" onChange={onPickPhotos} data-chat-photo-input />
                          </label>
                        )}
                        <p className="text-[11px] text-slate-400">最大{CHAT_MAX_PHOTOS}枚・1枚8MBまで。写真は査定のためだけに使います。</p>
                      </div>
                    )}

                    {step === 'contact' && (
                      <div className="space-y-3">
                        <div>
                          <label className="label" htmlFor="chat-name">お名前（必須）</label>
                          <input id="chat-name" className="input" autoComplete="name" value={answers.name} maxLength={100} onChange={(e) => set({ name: e.target.value })} placeholder="山田 太郎" />
                        </div>
                        <div>
                          <label className="label" htmlFor="chat-phone">電話番号（必須）</label>
                          <input id="chat-phone" className="input" type="tel" inputMode="tel" autoComplete="tel" value={answers.phone} maxLength={30} onChange={(e) => set({ phone: e.target.value })} placeholder="09012345678" />
                        </div>
                        <div>
                          <label className="label" htmlFor="chat-email">メールアドレス（任意）</label>
                          <input id="chat-email" className="input" type="email" inputMode="email" autoComplete="email" value={answers.email} maxLength={254} onChange={(e) => set({ email: e.target.value })} placeholder="査定結果の送付に使います" />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* 操作 */}
        {!done && (
          <div className="border-t border-slate-200 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
            {error && <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700">{error}</p>}
            <div className="flex items-center gap-2">
              {(prevStep(step) || returnToConfirm) && (
                <button type="button" onClick={goBack} className="btn-outline inline-flex min-h-12 items-center gap-1 px-4">
                  <ArrowLeft className="h-4 w-4" aria-hidden /> 戻る
                </button>
              )}
              {step === 'confirm' ? (
                <button type="button" onClick={submit} disabled={submitting || uploading > 0} data-chat-submit
                  className="btn-accent inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 disabled:opacity-60">
                  {submitting ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> 送信中…</> : 'この内容で査定を申し込む'}
                </button>
              ) : (
                <button type="button" onClick={goNext} disabled={step === 'photos' && uploading > 0}
                  className="btn-primary inline-flex min-h-12 flex-1 items-center justify-center gap-1 disabled:opacity-60">
                  {returnToConfirm ? '確認に戻る' : step === 'photos' && answers.photos.length === 0 ? '写真なしで次へ' : '次へ'} <ArrowRight className="h-4 w-4" aria-hidden />
                </button>
              )}
            </div>
            <p className="mt-2 text-center"><SmallPhoneLink /></p>
          </div>
        )}
      </div>
    </div>
  );
}

function Bubble({ who, children }: { who: 'staff' | 'me'; children: React.ReactNode }) {
  return who === 'staff' ? (
    <div className="flex justify-start">
      <div className="max-w-[88%] rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-3 py-2 text-sm leading-relaxed text-slate-800">{children}</div>
    </div>
  ) : (
    <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-navy-600 px-3 py-2 text-sm font-bold text-white">{children}</div>
  );
}

function UnknownButton({ active, onClick }: { active: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`w-full rounded-xl border-2 py-2.5 text-sm font-bold transition ${active ? 'border-amber-400 bg-amber-50 text-amber-800' : 'border-slate-200 text-slate-600 hover:border-slate-300'}`}>
      {active ? '「分からない」を選択中（もう一度押すと取り消し）' : '分からない'}
    </button>
  );
}
