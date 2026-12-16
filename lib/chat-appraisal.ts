// 査定ページ（/listings/valuation）の「入力が難しい方は、チャットで1つずつ答える」の流れ。
// 画面に依存しない部分（質問の順番・回答の検証・申込データの組み立て）をここにまとめ、テストで確かめる。
// 申込は既存の正式査定（POST /api/appraisal）にそのまま渡す。検証はサーバー側（lib/appraisal-input.ts）と同じ関数を使う。
import { checkEmail, checkPhone, MIN_YEAR } from '@/lib/appraisal-input';
import { MILEAGE_OPTIONS } from '@/lib/mileage';

/** 質問の順番：車種 → 年式 → 走行距離 → 写真 → 連絡先 → 確認 */
export const CHAT_STEPS = ['car', 'year', 'mileage', 'photos', 'contact'] as const;
export type ChatQuestion = (typeof CHAT_STEPS)[number];
export type ChatStep = ChatQuestion | 'confirm';

export const CHAT_MAX_PHOTOS = 10;

export const CHAT_QUESTIONS: Record<ChatQuestion, { label: string; ask: string; help: string }> = {
  car: { label: '車種', ask: 'お車のメーカーと車名を教えてください。', help: '車名が分からなければ、メーカーだけでも大丈夫です。' },
  year: { label: '年式', ask: '何年式のお車ですか？', help: '車検証の「初度登録年月」に書いてあります。分からなければ「分からない」を押してください。' },
  mileage: { label: '走行距離', ask: '走行距離はどのくらいですか？', help: 'メーターの数字の、だいたいで大丈夫です。' },
  photos: { label: '写真', ask: 'お車の写真を送ってください。', help: '前・後ろ・横・メーターなど。あとで送る場合は「写真なしで次へ」を押してください。' },
  contact: { label: '連絡先', ask: '担当者からのご連絡先を教えてください。', help: 'お名前と電話番号は必須です。メールは任意です。' },
};

export type ChatPhoto = { url: string; caption: string | null };

export type ChatAnswers = {
  maker: string;
  model: string;
  year: number | null;
  yearUnknown: boolean;
  mileageKm: number | null;
  mileageUnknown: boolean;
  photos: ChatPhoto[];
  name: string;
  phone: string;
  email: string;
};

export const EMPTY_ANSWERS: ChatAnswers = {
  maker: '', model: '', year: null, yearUnknown: false, mileageKm: null, mileageUnknown: false,
  photos: [], name: '', phone: '', email: '',
};

/** 1問目からの番号（1〜5）。確認は 6 */
export function stepNumber(step: ChatStep): number {
  return step === 'confirm' ? CHAT_STEPS.length + 1 : CHAT_STEPS.indexOf(step) + 1;
}

export function nextStep(step: ChatStep): ChatStep {
  if (step === 'confirm') return 'confirm';
  const i = CHAT_STEPS.indexOf(step);
  return i + 1 < CHAT_STEPS.length ? CHAT_STEPS[i + 1] : 'confirm';
}

export function prevStep(step: ChatStep): ChatStep | null {
  if (step === 'confirm') return CHAT_STEPS[CHAT_STEPS.length - 1];
  const i = CHAT_STEPS.indexOf(step);
  return i > 0 ? CHAT_STEPS[i - 1] : null;
}

/** その質問の答えに足りないところがあれば、お客様向けの短い文言を返す（問題なければ null） */
export function checkStep(step: ChatStep, a: ChatAnswers, now = new Date()): string | null {
  switch (step) {
    case 'car':
      return a.maker.trim() ? null : 'メーカーを選んでください。';
    case 'year': {
      if (a.yearUnknown) return null;
      const y = a.year ?? NaN;
      return Number.isInteger(y) && y >= MIN_YEAR && y <= now.getFullYear() + 1 ? null : '年式を選ぶか、「分からない」を押してください。';
    }
    case 'mileage':
      if (a.mileageUnknown) return null;
      return a.mileageKm != null && MILEAGE_OPTIONS.some((o) => o.value === a.mileageKm) ? null : '走行距離を選ぶか、「分からない」を押してください。';
    case 'photos':
      return null; // 写真は任意
    case 'contact':
      if (!a.name.trim()) return 'お名前を入力してください。';
      if (a.name.trim().length > 100) return 'お名前は100文字までで入力してください。';
      if (!checkPhone(a.phone)) return '電話番号を確認してください（例：09012345678）。';
      if (checkEmail(a.email) === false) return 'メールアドレスを確認してください。';
      return null;
    case 'confirm':
      return firstIncomplete(a, now) === 'confirm' ? null : '入力が足りない項目があります。';
  }
}

/** まだ答えていない最初の質問（すべて答えていれば 'confirm'） */
export function firstIncomplete(a: ChatAnswers, now = new Date()): ChatStep {
  for (const s of CHAT_STEPS) if (checkStep(s, a, now)) return s;
  return 'confirm';
}

/** 年式が分からないときに仮で入れる年（申込の検証を通すため。備考に「分からない」と残す） */
export const unknownYear = (now = new Date()) => now.getFullYear() - 10;

export function mileageLabel(km: number | null): string {
  return MILEAGE_OPTIONS.find((o) => o.value === km)?.label ?? '';
}

/** 確認画面の一覧（修正ボタン用に、どの質問かも返す） */
export function summarize(a: ChatAnswers): { step: ChatQuestion; label: string; value: string }[] {
  return [
    { step: 'car', label: CHAT_QUESTIONS.car.label, value: [a.maker, a.model].filter((s) => s.trim()).join(' ') || '未回答' },
    { step: 'year', label: CHAT_QUESTIONS.year.label, value: a.yearUnknown ? '分からない' : a.year ? `${a.year}年` : '未回答' },
    { step: 'mileage', label: CHAT_QUESTIONS.mileage.label, value: a.mileageUnknown ? '分からない' : mileageLabel(a.mileageKm) || '未回答' },
    { step: 'photos', label: CHAT_QUESTIONS.photos.label, value: a.photos.length ? `${a.photos.length}枚` : 'なし（あとで送る）' },
    {
      step: 'contact',
      label: CHAT_QUESTIONS.contact.label,
      value: [a.name.trim() && `${a.name.trim()} 様`, a.phone.trim(), a.email.trim()].filter(Boolean).join(' / ') || '未回答',
    },
  ];
}

/** 既存の正式査定（POST /api/appraisal）に送る内容 */
export function buildAppraisalBody(a: ChatAnswers, now = new Date(), page?: { pageUrl?: string; referrer?: string }) {
  const notes = [
    'チャット形式（1問ずつ）で入力されたお申し込みです。',
    a.yearUnknown ? `年式：分からない（仮に${unknownYear(now)}年で受付）` : null,
    a.mileageUnknown ? '走行距離：分からない' : null,
    '車の状態：未回答（写真・担当者の確認で判断）',
  ].filter(Boolean).join('\n');
  return {
    maker: a.maker.trim(),
    model: a.model.trim() || undefined,
    year: a.yearUnknown || a.year == null ? unknownYear(now) : a.year,
    mileageKm: a.mileageUnknown || a.mileageKm == null ? 0 : a.mileageKm,
    condition: 'good' as const,
    name: a.name.trim(),
    phone: a.phone.trim(),
    email: a.email.trim() || undefined,
    preferredContact: 'どちらでも',
    notes,
    photos: a.photos.slice(0, CHAT_MAX_PHOTOS).map((p) => ({ url: p.url, caption: p.caption })),
    ...(page?.pageUrl ? { pageUrl: page.pageUrl } : {}),
    ...(page?.referrer ? { referrer: page.referrer } : {}),
  };
}
