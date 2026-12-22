import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAT_STEPS, CHAT_QUESTIONS, EMPTY_ANSWERS, buildAppraisalBody, checkStep, firstIncomplete,
  nextStep, prevStep, stepNumber, summarize, unknownYear, type ChatAnswers,
} from '../lib/chat-appraisal';
import { checkVehicle, checkPhone } from '../lib/appraisal-input';

const NOW = new Date('2026-12-16T00:00:00+09:00');
const full: ChatAnswers = {
  ...EMPTY_ANSWERS, maker: 'トヨタ', model: 'プリウス', year: 2018, mileageKm: 55000,
  photos: [{ url: 'https://x.supabase.co/storage/v1/object/public/listing-images/appraisals/a/1.jpg', caption: null }],
  name: 'テスト 太郎', phone: '090-3210-8765', email: '',
};

test('チャット：質問の順番は 車種→年式→走行距離→写真→連絡先→確認', () => {
  assert.deepEqual([...CHAT_STEPS], ['car', 'year', 'mileage', 'photos', 'contact']);
  assert.deepEqual(CHAT_STEPS.map((s) => CHAT_QUESTIONS[s].label), ['車種', '年式', '走行距離', '写真', '連絡先']);
  const seen: string[] = [];
  let s: ReturnType<typeof nextStep> = 'car';
  for (let i = 0; i < 6; i++) { seen.push(s); s = nextStep(s); }
  assert.deepEqual(seen, ['car', 'year', 'mileage', 'photos', 'contact', 'confirm']);
  assert.equal(prevStep('car'), null);
  assert.equal(prevStep('year'), 'car');
  assert.equal(prevStep('confirm'), 'contact');
  assert.equal(stepNumber('car'), 1);
  assert.equal(stepNumber('confirm'), 6);
});

test('チャット：各質問の検証（必須・分からない・任意）', () => {
  assert.ok(checkStep('car', EMPTY_ANSWERS, NOW));
  assert.equal(checkStep('car', { ...EMPTY_ANSWERS, maker: 'ホンダ' }, NOW), null);
  assert.ok(checkStep('year', EMPTY_ANSWERS, NOW));
  assert.equal(checkStep('year', { ...EMPTY_ANSWERS, yearUnknown: true }, NOW), null);
  assert.ok(checkStep('year', { ...EMPTY_ANSWERS, year: 2030 }, NOW));
  assert.ok(checkStep('mileage', { ...EMPTY_ANSWERS, mileageKm: 12345 }, NOW), '選択肢にない値は不可');
  assert.equal(checkStep('mileage', { ...EMPTY_ANSWERS, mileageUnknown: true }, NOW), null);
  assert.equal(checkStep('photos', EMPTY_ANSWERS, NOW), null, '写真は任意');
  assert.ok(checkStep('contact', { ...full, name: '' }, NOW));
  assert.ok(checkStep('contact', { ...full, phone: '12' }, NOW));
  assert.ok(checkStep('contact', { ...full, email: 'abc' }, NOW));
  assert.equal(checkStep('contact', { ...full, phone: '０９０-３２１０-８７６５' }, NOW), null, '全角・ハイフンも既存仕様どおり可');
  assert.equal(firstIncomplete(EMPTY_ANSWERS, NOW), 'car');
  assert.equal(firstIncomplete({ ...full, mileageKm: null }, NOW), 'mileage');
  assert.equal(firstIncomplete(full, NOW), 'confirm');
  assert.equal(checkStep('confirm', full, NOW), null);
});

test('チャット：申込データは既存の正式査定の検証を通る', () => {
  const body = buildAppraisalBody(full, NOW, { pageUrl: 'https://buymo.me/listings/valuation' });
  assert.equal(body.maker, 'トヨタ');
  assert.equal(body.model, 'プリウス');
  assert.equal(body.year, 2018);
  assert.equal(body.mileageKm, 55000);
  assert.equal(body.email, undefined);
  assert.equal(body.photos.length, 1);
  assert.match(body.notes, /チャット形式/);
  assert.equal(body.pageUrl, 'https://buymo.me/listings/valuation');
  assert.ok(checkVehicle(body, NOW).ok);
  assert.ok(checkPhone(body.phone));
});

test('チャット：年式・走行距離が分からないときは仮の値で受け付け、備考に残す', () => {
  const a = { ...full, year: null, yearUnknown: true, mileageKm: null, mileageUnknown: true };
  const body = buildAppraisalBody(a, NOW);
  assert.equal(body.year, unknownYear(NOW));
  assert.equal(body.mileageKm, 0);
  assert.match(body.notes, /年式：分からない/);
  assert.match(body.notes, /走行距離：分からない/);
  assert.ok(checkVehicle(body, NOW).ok);
  const sum = summarize(a);
  assert.deepEqual(sum.map((r) => r.step), ['car', 'year', 'mileage', 'photos', 'contact']);
  assert.equal(sum[1].value, '分からない');
});
