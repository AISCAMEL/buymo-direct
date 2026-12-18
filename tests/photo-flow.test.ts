import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHOTO_GUIDE } from '../lib/photo-guide';
import {
  DRAFT_MAX_AGE_MS,
  DRAFT_VERSION,
  REQUIRED_LABELS,
  STEP_COUNT,
  filledCount,
  firstMissingStep,
  firstUnvisitedStep,
  initialFlow,
  missingRequired,
  nextAfter,
  parseDraft,
  slotState,
} from '../lib/photo-flow';

const L = PHOTO_GUIDE.map((g) => g.label);

test('撮影順はフロント→リア→左→右→室内前→室内後→メーター→エンジン→傷の9カット', () => {
  assert.equal(STEP_COUNT, 9);
  assert.deepEqual(L, [
    'フロント（正面）', 'リア（背面）', '左サイド', '右サイド', '室内（前席）', '室内（後席）', 'メーター', 'エンジンルーム', '傷・気になる箇所',
  ]);
});

test('必須はフロントとリアだけ', () => {
  assert.deepEqual(REQUIRED_LABELS, ['フロント（正面）', 'リア（背面）']);
  assert.deepEqual(missingRequired([]), REQUIRED_LABELS);
  assert.deepEqual(missingRequired([L[0], undefined, L[4]]), ['リア（背面）']);
  assert.deepEqual(missingRequired([L[1], L[0]]), []);
});

test('撮影済み枚数はガイドのカットだけ数える（その他の写真は数えない）', () => {
  assert.equal(filledCount([L[0], L[0], undefined, 'その他', L[8]]), 2);
});

test('カットの状態：写真があれば撮影済み、なければ あとで／スキップ／未撮影', () => {
  const st = { [L[2]]: 'later' as const, [L[3]]: 'skipped' as const, [L[0]]: 'later' as const };
  assert.equal(slotState(L[0], [L[0]], st), 'done');
  assert.equal(slotState(L[2], [], st), 'later');
  assert.equal(slotState(L[3], [], st), 'skipped');
  assert.equal(slotState(L[4], [], st), 'empty');
});

test('次へ：最後（9枚目）の次は一覧', () => {
  assert.deepEqual(nextAfter(0), { view: 'step', step: 1 });
  assert.deepEqual(nextAfter(7), { view: 'step', step: 8 });
  assert.deepEqual(nextAfter(8), { view: 'summary', step: 8 });
});

test('最初の画面：何もなければフロントから、途中なら続きから、全部着手済みなら一覧', () => {
  assert.deepEqual(initialFlow([], {}), { view: 'step', step: 0 });
  assert.deepEqual(initialFlow([L[0], L[1]], { [L[2]]: 'skipped' }), { view: 'step', step: 3 });
  const all = Object.fromEntries(L.slice(2).map((l) => [l, 'later' as const]));
  assert.deepEqual(initialFlow([L[0], L[1]], all), { view: 'summary', step: 0 });
});

test('撮影を続ける位置：あとで・スキップも含めて写真の無い最初のカット', () => {
  assert.equal(firstUnvisitedStep([L[0]], { [L[1]]: 'later' }), 2);
  assert.equal(firstMissingStep([L[0]]), 1);
  assert.equal(firstMissingStep(L), -1);
});

const NOW = 1_800_000_000_000;
const buf = (n = 8) => new Uint8Array(n).fill(1).buffer;

test('下書き：正しい形なら復元、写真と進み具合を保つ', () => {
  const d = parseDraft(
    {
      v: DRAFT_VERSION,
      savedAt: NOW - 1000,
      view: 'step',
      step: 3,
      status: { [L[2]]: 'later' },
      photos: [
        { caption: L[0], type: 'image/jpeg', data: buf() },
        { caption: L[1], type: 'image/jpeg', data: buf() },
        { caption: null, type: 'image/png', data: buf() },
      ],
    },
    NOW,
  );
  assert.ok(d);
  assert.equal(d.step, 3);
  assert.equal(d.view, 'step');
  assert.deepEqual(d.status, { [L[2]]: 'later' });
  assert.deepEqual(d.photos.map((p) => p.caption), [L[0], L[1], null]);
});

test('下書き：壊れた値・古い値・空の値は復元しない', () => {
  assert.equal(parseDraft(null, NOW), null);
  assert.equal(parseDraft('x', NOW), null);
  assert.equal(parseDraft({ v: 999, savedAt: NOW, photos: [{ caption: L[0], data: buf() }] }, NOW), null);
  assert.equal(parseDraft({ v: DRAFT_VERSION, savedAt: NOW - DRAFT_MAX_AGE_MS - 1, photos: [{ caption: L[0], data: buf() }] }, NOW), null);
  assert.equal(parseDraft({ v: DRAFT_VERSION, savedAt: NOW, photos: [], status: {} }, NOW), null);
});

test('下書き：知らないカット名・重複・不正な状態・範囲外の位置は除く', () => {
  const d = parseDraft(
    {
      v: DRAFT_VERSION,
      savedAt: NOW,
      view: 'weird',
      step: 42,
      status: { [L[0]]: 'later', [L[5]]: 'gone', 存在しない: 'later', [L[6]]: 'skipped' },
      photos: [
        { caption: L[0], type: 'image/jpeg', data: buf() },
        { caption: L[0], type: 'image/jpeg', data: buf() },
        { caption: '存在しないカット', type: 'text/html', data: buf() },
        { caption: L[2], type: 'image/jpeg', data: new ArrayBuffer(0) },
        { caption: L[3], type: 'image/jpeg', data: 'not-a-buffer' },
      ],
    },
    NOW,
  );
  assert.ok(d);
  assert.equal(d.view, 'step');
  assert.equal(d.step, 0);
  // 写真のあるフロントの「あとで」は消え、メーターのスキップだけ残る
  assert.deepEqual(d.status, { [L[6]]: 'skipped' });
  assert.deepEqual(d.photos.map((p) => [p.caption, p.type]), [[L[0], 'image/jpeg'], [null, 'image/jpeg']]);
});
