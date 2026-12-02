// BUYMO加盟店アカデミー：カリキュラム（10コース・48レッスン）と修了レベルの判定。クライアント/サーバー両用。
// 本文は academy-data.json（カリキュラム原稿から生成）。数字や制度が変わったら JSON を更新する。
import data from './academy-data.json';

export type QuizItem = { q: string; a: string };
export type Lesson = { id: string; title: string; goal: string; points: string[]; checklist: string[]; quiz: QuizItem[] };
export type Course = { no: number; title: string; required: boolean; lessons: Lesson[] };

export const COURSES: Course[] = data as Course[];
export const ALL_LESSONS: (Lesson & { course: number })[] = COURSES.flatMap((c) => c.lessons.map((l) => ({ ...l, course: c.no })));
export const LESSON_UPDATED = '2026-12-02';

/** 修了レベル。ステップ1で案件の受付、ステップ2で立て替え申請ができる。 */
export const STEPS = [
  { step: 1, name: 'ステップ1 入門', courses: [0, 1, 2], unlock: '案件の受付ができるようになります' },
  { step: 2, name: 'ステップ2 実務', courses: [3, 4, 5, 6, 7], unlock: '資金の立て替えを申請できるようになります' },
  { step: 3, name: 'ステップ3 経営', courses: [8, 9], unlock: '「BUYMO認定加盟店」バッジが付きます' },
] as const;

export function findLesson(id: string) {
  const i = ALL_LESSONS.findIndex((l) => l.id === id);
  if (i < 0) return null;
  return { lesson: ALL_LESSONS[i], prev: ALL_LESSONS[i - 1] ?? null, next: ALL_LESSONS[i + 1] ?? null, course: COURSES.find((c) => c.no === ALL_LESSONS[i].course)! };
}

export function courseDone(course: Course, done: Set<string>): number {
  return course.lessons.filter((l) => done.has(l.id)).length;
}

/** 修了したレッスンから、到達したステップ（0〜3）を返す。前のステップを飛ばして上がることはない。 */
export function levelOf(done: Set<string>): number {
  let level = 0;
  for (const s of STEPS) {
    const ok = s.courses.every((no) => {
      const c = COURSES.find((x) => x.no === no);
      return !!c && courseDone(c, done) === c.lessons.length;
    });
    if (!ok) break;
    level = s.step;
  }
  return level;
}

/** 次に学ぶレッスン（まだ修了していない最初のもの） */
export function nextLesson(done: Set<string>) {
  return ALL_LESSONS.find((l) => !done.has(l.id)) ?? null;
}

export function isMissingTable(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === '42P01' || err.code === 'PGRST205' || /does not exist|Could not find the table/i.test(err.message ?? '');
}
