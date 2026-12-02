import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COURSES, ALL_LESSONS, levelOf, nextLesson, findLesson } from '../lib/academy';

test('10コース・48レッスン', () => {
  assert.equal(COURSES.length, 10);
  assert.equal(ALL_LESSONS.length, 48);
  assert.equal(new Set(ALL_LESSONS.map((l) => l.id)).size, 48);
});

test('コース0〜2を修了するとステップ1', () => {
  const done = new Set(ALL_LESSONS.filter((l) => l.course <= 2).map((l) => l.id));
  assert.equal(levelOf(done), 1);
  assert.equal(nextLesson(done)?.id, '3-1');
});

test('ステップ1を飛ばしてステップ2にはならない', () => {
  const done = new Set(ALL_LESSONS.filter((l) => l.course >= 3 && l.course <= 7).map((l) => l.id));
  assert.equal(levelOf(done), 0);
});

test('全部修了でステップ3、前後のレッスンがたどれる', () => {
  assert.equal(levelOf(new Set(ALL_LESSONS.map((l) => l.id))), 3);
  const f = findLesson('0-1')!;
  assert.equal(f.prev, null);
  assert.equal(f.next?.id, '0-2');
});
