'use client';

// 出品フォームの車両写真：1画面1カットの撮影フロー＋9枚の確認一覧。
// 状態（どの画面か・写真・あとで/スキップ）は親（ListingForm）が持ち、ここは表示と操作だけ。

import { useEffect, useRef } from 'react';
import { Camera, ImagePlus, ArrowLeft, ArrowRight, Check, Clock, SkipForward, RotateCcw, LayoutGrid, Trash2, AlertTriangle, ChevronDown, History } from 'lucide-react';
import { PHOTO_GUIDE } from '@/lib/photo-guide';
import {
  STEP_COUNT,
  filledCount,
  firstMissingStep,
  missingRequired,
  nextAfter,
  slotState,
  type PhotoView,
  type SlotStatus,
} from '@/lib/photo-flow';
import { PhotoAngleArt } from '@/components/listing-photos/PhotoAngleArt';

export type FlowImage = { key: string; url: string; caption?: string };
export type FlowNav = { view: PhotoView; step: number; fromSummary: boolean };

export function PhotoStepFlow({
  images,
  status,
  nav,
  onNavigate,
  onSetPhoto,
  onRemovePhoto,
  onSetStatus,
  onContinue,
  requireFrontRear,
  showMissingAlert,
  restoredCount,
  onDiscardDraft,
  draftEnabled,
}: {
  images: FlowImage[];
  status: Record<string, SlotStatus>;
  nav: FlowNav;
  onNavigate: (nav: FlowNav) => void;
  onSetPhoto: (label: string, file: File) => void;
  onRemovePhoto: (key: string) => void;
  onSetStatus: (label: string, s: SlotStatus) => void;
  onContinue: () => void;
  requireFrontRear: boolean;
  /** 送信しようとして必須が足りなかったとき true（一覧で強調する） */
  showMissingAlert: boolean;
  /** 前回の下書きから復元した写真の枚数（復元していなければ null） */
  restoredCount: number | null;
  onDiscardDraft: () => void;
  draftEnabled: boolean;
}) {
  const captions = images.map((im) => im.caption);
  const filled = filledCount(captions);
  const missing = requireFrontRear ? missingRequired(captions) : [];

  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  // 写真を入れる先は、いま表示しているカット
  const pickLabelRef = useRef<string>('');
  pickLabelRef.current = PHOTO_GUIDE[Math.min(Math.max(nav.step, 0), STEP_COUNT - 1)].label;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const interacted = useRef(false);

  // 画面が変わったら見出しへフォーカス（読み上げ・キーボード操作向け）。最初の表示では動かさない。
  useEffect(() => {
    if (!interacted.current) return;
    headingRef.current?.focus({ preventScroll: true });
    // 次の画面の先頭（進捗・カット名・撮影ボタン）が見えるように
    rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [nav.view, nav.step]);

  function go(next: FlowNav) {
    interacted.current = true;
    onNavigate(next);
  }

  function openPicker(kind: 'camera' | 'library') {
    (kind === 'camera' ? cameraRef : libraryRef).current?.click();
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || nav.view !== 'step') return;
    interacted.current = true;
    onSetPhoto(pickLabelRef.current, file);
  }

  const inputs = (
    <>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden tabIndex={-1} aria-hidden="true" onChange={onFile} data-testid="photo-camera-input" />
      <input ref={libraryRef} type="file" accept="image/*" hidden tabIndex={-1} aria-hidden="true" onChange={onFile} data-testid="photo-library-input" />
    </>
  );

  const restoredBanner =
    restoredCount !== null ? (
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-navy-200 bg-navy-50 px-3 py-2.5 text-sm text-navy-800" role="status">
        <History className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1 font-bold">前回の続きです（{restoredCount}枚を復元）</span>
        <button type="button" onClick={onDiscardDraft} className="min-h-[44px] rounded-full px-3 text-xs font-bold text-slate-500 underline hover:bg-white">
          最初からやり直す
        </button>
      </div>
    ) : null;

  // ── 9枚の確認一覧 ───────────────────────────────────────────────────────────
  if (nav.view === 'summary') {
    const resumeAt = firstMissingStep(captions);
    return (
      <div ref={rootRef} className="scroll-mt-20" data-testid="photo-summary">
        {inputs}
        {restoredBanner}
        <h3 ref={headingRef} tabIndex={-1} className="text-xl font-black text-navy-800 outline-none">
          写真の確認 <span className="text-navy-500">{filled}/{STEP_COUNT}枚</span>
        </h3>
        <p className="mb-3 text-sm text-slate-500">写真をタップすると、そのカットを撮り直せます。</p>

        {missing.length > 0 && (
          <div
            className={`mb-3 rounded-xl border-2 p-3 ${showMissingAlert ? 'border-red-400 bg-red-50' : 'border-amber-300 bg-amber-50'}`}
            role={showMissingAlert ? 'alert' : undefined}
          >
            <p className={`flex items-start gap-1.5 text-sm font-black ${showMissingAlert ? 'text-red-700' : 'text-amber-800'}`}>
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{missing.join('・')}の写真がまだです（出品に必須）</span>
            </p>
            <button
              type="button"
              onClick={() => go({ view: 'step', step: PHOTO_GUIDE.findIndex((g) => g.label === missing[0]), fromSummary: true })}
              className="btn-primary mt-2 w-full text-base"
            >
              <Camera className="h-5 w-5" aria-hidden="true" />
              {missing[0]}を撮る
            </button>
          </div>
        )}

        <ul className="grid grid-cols-3 gap-2 sm:gap-3">
          {PHOTO_GUIDE.map((g, i) => {
            const img = images.find((im) => im.caption === g.label);
            const st = slotState(g.label, captions, status);
            const needs = requireFrontRear && g.required && !img;
            return (
              <li key={g.label}>
                <button
                  type="button"
                  onClick={() => go({ view: 'step', step: i, fromSummary: true })}
                  className={`group block w-full overflow-hidden rounded-xl border-2 text-left transition focus:outline-none focus:ring-2 focus:ring-navy-400 focus:ring-offset-2 ${
                    img ? 'border-navy-300' : needs ? 'border-red-300 bg-red-50/60' : 'border-dashed border-slate-300 bg-slate-50'
                  }`}
                  aria-label={`${i + 1}枚目 ${g.label}：${img ? '撮影済み・撮り直す' : st === 'later' ? 'あとで撮る' : st === 'skipped' ? 'スキップ' : '未撮影'}${needs ? '（必須）' : ''}`}
                >
                  <span className="relative block aspect-[4/3] w-full bg-white">
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={img.url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <PhotoAngleArt label={g.label} className={`h-full w-full p-2 ${needs ? 'text-red-300' : 'text-slate-300'}`} />
                    )}
                    <span className="absolute left-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-navy-700/85 text-xs font-black text-white">{i + 1}</span>
                    {img && (
                      <span className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-emerald-500 text-white">
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </span>
                    )}
                    {i === 0 && img && <span className="badge absolute bottom-1 left-1 bg-navy-500 text-white">表紙</span>}
                  </span>
                  <span className="block px-1.5 py-1.5">
                    <span className="block text-xs font-bold leading-tight text-navy-800">{g.label}</span>
                    <span
                      className={`mt-0.5 block text-[11px] font-bold leading-tight ${
                        img ? 'text-emerald-600' : needs ? 'text-red-600' : st === 'later' ? 'text-amber-700' : 'text-slate-500'
                      }`}
                    >
                      {img ? '撮影済み' : needs ? '必須・未撮影' : st === 'later' ? 'あとで撮る' : st === 'skipped' ? 'スキップ' : '未撮影'}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="mt-4 grid gap-2">
          <button type="button" onClick={onContinue} className="btn-accent min-h-[56px] w-full text-base" data-testid="photo-continue">
            フォームの続きへ進む
            <ChevronDown className="h-5 w-5" aria-hidden="true" />
          </button>
          {resumeAt >= 0 && (
            <button type="button" onClick={() => go({ view: 'step', step: resumeAt, fromSummary: false })} className="btn-outline min-h-[52px] w-full text-base">
              <Camera className="h-5 w-5" aria-hidden="true" />
              {resumeAt + 1}枚目（{PHOTO_GUIDE[resumeAt].label}）から撮影を続ける
            </button>
          )}
        </div>
        {draftEnabled && <p className="mt-2 text-center text-xs text-slate-400">撮った写真はこの端末に自動で保存されます（出品するまで公開されません）</p>}
      </div>
    );
  }

  // ── 1画面1カット ───────────────────────────────────────────────────────────
  const i = Math.min(Math.max(nav.step, 0), STEP_COUNT - 1);
  const g = PHOTO_GUIDE[i];
  const img = images.find((im) => im.caption === g.label);
  const isRequired = requireFrontRear && !!g.required;
  const advance = nav.fromSummary ? { view: 'summary' as const, step: i, fromSummary: false } : { ...nextAfter(i), fromSummary: false };
  const advanceLabel = nav.fromSummary ? '一覧へ戻る' : i + 1 >= STEP_COUNT ? '一覧で確認する' : 'この写真で次へ';

  function back() {
    if (nav.fromSummary) go({ view: 'summary', step: i, fromSummary: false });
    else if (i > 0) go({ view: 'step', step: i - 1, fromSummary: false });
  }
  function markAndGo(s: SlotStatus) {
    onSetStatus(g.label, s);
    go(advance);
  }

  const plain = 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 focus:ring-navy-400';
  const toSummary = () => go({ view: 'summary', step: i, fromSummary: false });
  const subActions: { id: string; label: string; icon: typeof Camera; onClick: () => void; cls: string; disabled?: boolean }[] = [
    nav.fromSummary
      ? { id: 'back', label: '一覧へ', icon: ArrowLeft, onClick: back, cls: plain }
      : { id: 'back', label: '戻る', icon: ArrowLeft, onClick: back, cls: plain, disabled: i === 0 },
  ];
  if (img) {
    if (!nav.fromSummary) subActions.push({ id: 'list', label: '一覧', icon: LayoutGrid, onClick: toSummary, cls: plain });
    subActions.push({ id: 'remove', label: '消す', icon: Trash2, onClick: () => onRemovePhoto(img.key), cls: 'border-slate-200 bg-white text-red-600 hover:bg-red-50 focus:ring-red-300' });
  } else {
    subActions.push({ id: 'later', label: 'あとで撮る', icon: Clock, onClick: () => markAndGo('later'), cls: 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 focus:ring-amber-300' });
    if (!isRequired) subActions.push({ id: 'skip', label: 'スキップ', icon: SkipForward, onClick: () => markAndGo('skipped'), cls: plain });
    else if (!nav.fromSummary) subActions.push({ id: 'list', label: '一覧', icon: LayoutGrid, onClick: toSummary, cls: plain });
  }

  return (
    <div ref={rootRef} className="scroll-mt-20" data-testid="photo-step" data-step={i + 1}>
      {inputs}
      {restoredBanner}

      {/* 進捗 */}
      <div className="mb-2 flex items-center gap-2">
        <span className="rounded-full bg-navy-500 px-3 py-1 text-sm font-black text-white" aria-hidden="true">
          {i + 1}/{STEP_COUNT}枚目
        </span>
        <span className="text-xs font-bold text-slate-500">撮影済み {filled}枚</span>
      </div>
      <ol className="mb-3 grid grid-cols-9 gap-1" aria-hidden="true">
        {PHOTO_GUIDE.map((p, k) => {
          const st = slotState(p.label, captions, status);
          return (
            <li
              key={p.label}
              className={`h-2 rounded-full ${
                k === i ? 'bg-navy-500 ring-2 ring-navy-200' : st === 'done' ? 'bg-emerald-400' : st === 'later' ? 'bg-amber-300' : st === 'skipped' ? 'bg-slate-300' : 'bg-slate-200'
              }`}
            />
          );
        })}
      </ol>

      {/* カット名・撮り方 */}
      <h3 ref={headingRef} tabIndex={-1} className="flex flex-wrap items-center gap-2 text-2xl font-black leading-tight text-navy-800 outline-none">
        <span className="sr-only">{i + 1}/{STEP_COUNT}枚目 </span>
        {g.label}
        {isRequired && <span className="badge bg-red-100 text-sm text-red-700">必須</span>}
      </h3>
      <p className="mb-2 text-lg font-bold text-slate-600">{g.hint}</p>

      {/* 見本 or プレビュー */}
      <div aria-live="polite">
        {img ? (
          <figure className="overflow-hidden rounded-2xl border-2 border-emerald-400 bg-slate-900">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt={`${g.label}のプレビュー`} className="mx-auto max-h-[40vh] w-full object-contain" data-testid="photo-preview" />
            <figcaption className="flex items-center justify-center gap-1.5 bg-emerald-50 py-2 text-sm font-black text-emerald-700">
              <Check className="h-4 w-4" aria-hidden="true" />
              この写真でよければ「{advanceLabel}」
            </figcaption>
          </figure>
        ) : (
          <div className="rounded-2xl border-2 border-dashed border-navy-200 bg-navy-50/50 px-4 py-2 text-navy-500">
            <PhotoAngleArt label={g.label} className="mx-auto h-[clamp(96px,20vh,190px)] w-full" />
            <p className="text-center text-xs font-bold text-navy-600">こんな向きで撮ります</p>
          </div>
        )}
      </div>

      {/* 主ボタン */}
      <div className="mt-4 grid gap-2">
        {img ? (
          <>
            <button type="button" onClick={() => go(advance)} className="btn-accent min-h-[60px] w-full text-lg" data-testid="photo-next">
              {advanceLabel}
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => openPicker('camera')} className="btn-outline min-h-[52px] w-full px-2 text-base">
                <RotateCcw className="h-5 w-5" aria-hidden="true" />
                撮り直す
              </button>
              <button type="button" onClick={() => openPicker('library')} className="btn-outline min-h-[52px] w-full px-2 text-base">
                <ImagePlus className="h-5 w-5" aria-hidden="true" />
                選び直す
              </button>
            </div>
          </>
        ) : (
          <>
            <button type="button" onClick={() => openPicker('camera')} className="btn-accent min-h-[64px] w-full text-lg" data-testid="photo-camera">
              <Camera className="h-6 w-6" aria-hidden="true" />
              カメラで撮る
            </button>
            <button type="button" onClick={() => openPicker('library')} className="btn-outline min-h-[52px] w-full text-base" data-testid="photo-library">
              <ImagePlus className="h-5 w-5" aria-hidden="true" />
              写真から選ぶ
            </button>
          </>
        )}
      </div>

      {/* サブ操作：戻る・あとで・スキップ・一覧・消す */}
      <div className={`mt-3 grid gap-2 ${subActions.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {subActions.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={a.onClick}
            disabled={a.disabled}
            data-testid={`photo-${a.id}`}
            className={`flex min-h-[48px] items-center justify-center gap-1 rounded-xl border px-1 text-sm font-bold focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-40 ${a.cls}`}
          >
            <a.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {a.label}
          </button>
        ))}
      </div>
      {draftEnabled && <p className="mt-3 text-center text-xs text-slate-400">途中でやめても、この端末に保存されます</p>}
    </div>
  );
}
