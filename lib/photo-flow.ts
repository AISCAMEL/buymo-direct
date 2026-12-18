// 出品フォームの「1画面1カット」撮影フローの判定ロジック（画面・保存から独立した純粋関数）。
// 写真のデータ形式（listing_images.caption = PHOTO_GUIDE の label）はそのまま使う。

import { PHOTO_GUIDE } from '@/lib/photo-guide';

/** 撮らずに進んだカットの扱い。later＝あとで撮る／skipped＝撮らない。 */
export type SlotStatus = 'skipped' | 'later';
export type SlotState = 'done' | SlotStatus | 'empty';
export type PhotoView = 'step' | 'summary';

export const STEP_COUNT = PHOTO_GUIDE.length;
export const REQUIRED_LABELS: string[] = PHOTO_GUIDE.filter((g) => g.required).map((g) => g.label);

type Caption = string | null | undefined;

function hasPhoto(captions: Caption[], label: string): boolean {
  return captions.some((c) => c === label);
}

/** そのカットの状態（写真あり／あとで／スキップ／未着手）。 */
export function slotState(label: string, captions: Caption[], status: Record<string, SlotStatus>): SlotState {
  if (hasPhoto(captions, label)) return 'done';
  return status[label] ?? 'empty';
}

/** 撮影済みのカット数（9カット中）。 */
export function filledCount(captions: Caption[]): number {
  return PHOTO_GUIDE.filter((g) => hasPhoto(captions, g.label)).length;
}

/** 未撮影の必須カット（フロント・リア）のラベル。 */
export function missingRequired(captions: Caption[]): string[] {
  return REQUIRED_LABELS.filter((l) => !hasPhoto(captions, l));
}

/** 写真が無く、あとで・スキップも選んでいない最初のカット。すべて済みなら -1。 */
export function firstUnvisitedStep(captions: Caption[], status: Record<string, SlotStatus>): number {
  return PHOTO_GUIDE.findIndex((g) => slotState(g.label, captions, status) === 'empty');
}

/** 写真が無い最初のカット（あとで・スキップを含む）。すべて撮影済みなら -1。 */
export function firstMissingStep(captions: Caption[]): number {
  return PHOTO_GUIDE.findIndex((g) => !hasPhoto(captions, g.label));
}

/** 「次へ」で行く先。最後のカットの次は一覧（確認画面）。 */
export function nextAfter(index: number): { view: PhotoView; step: number } {
  return index + 1 >= STEP_COUNT ? { view: 'summary', step: STEP_COUNT - 1 } : { view: 'step', step: index + 1 };
}

/**
 * フォームを開いたときの画面。
 * 写真が1枚も無ければフロントから。途中まで撮ってあれば、続き（未着手の最初のカット）から。
 * すべて着手済み（撮影・あとで・スキップ）なら一覧。
 */
export function initialFlow(captions: Caption[], status: Record<string, SlotStatus>): { view: PhotoView; step: number } {
  const next = firstUnvisitedStep(captions, status);
  return next < 0 ? { view: 'summary', step: 0 } : { view: 'step', step: next };
}

// ── 下書き（端末内保存）の形式チェック ─────────────────────────────────────────

export const DRAFT_VERSION = 1;
/** これより古い下書きは復元しない（30日）。 */
export const DRAFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export type DraftPhoto = { caption: string | null; type: string; data: ArrayBuffer };
export type PhotoDraft = {
  v: number;
  savedAt: number;
  view: PhotoView;
  step: number;
  status: Record<string, SlotStatus>;
  photos: DraftPhoto[];
};

const LABELS = new Set(PHOTO_GUIDE.map((g) => g.label));

/** IndexedDB から読んだ値を検証して、使える下書きだけを返す（壊れた値・古い値は null）。 */
export function parseDraft(raw: unknown, now: number = Date.now()): PhotoDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<PhotoDraft>;
  if (r.v !== DRAFT_VERSION || typeof r.savedAt !== 'number') return null;
  if (now - r.savedAt > DRAFT_MAX_AGE_MS) return null;

  const photos: DraftPhoto[] = [];
  const seen = new Set<string>();
  for (const p of Array.isArray(r.photos) ? r.photos : []) {
    if (!p || !(p.data instanceof ArrayBuffer) || p.data.byteLength === 0) continue;
    const caption = typeof p.caption === 'string' && LABELS.has(p.caption) ? p.caption : null;
    if (caption) {
      if (seen.has(caption)) continue; // 同じカットは1枚だけ
      seen.add(caption);
    }
    photos.push({ caption, type: typeof p.type === 'string' && p.type.startsWith('image/') ? p.type : 'image/jpeg', data: p.data });
  }

  const status: Record<string, SlotStatus> = {};
  if (r.status && typeof r.status === 'object') {
    for (const [k, v] of Object.entries(r.status)) {
      if (LABELS.has(k) && (v === 'skipped' || v === 'later') && !seen.has(k)) status[k] = v;
    }
  }

  const step = Number.isInteger(r.step) && (r.step as number) >= 0 && (r.step as number) < STEP_COUNT ? (r.step as number) : 0;
  const view: PhotoView = r.view === 'summary' ? 'summary' : 'step';
  if (photos.length === 0 && Object.keys(status).length === 0) return null; // 中身のない下書き
  return { v: DRAFT_VERSION, savedAt: r.savedAt, view, step, status, photos };
}
