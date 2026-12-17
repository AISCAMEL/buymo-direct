// 口コミ導線のルール（法務確認前の案）。
// ・依頼は取引の完了後のみ。特典は付けない（ステマ・景表法の観点）。星の数で載せる・載せないを選ばない。
// ・Googleビジネスプロフィールの口コミは「依頼してよいがインセンティブ・選別をしない」前提。

export const REVIEW_RULES = {
  /** 完了から何日後に最初の依頼を出すか */
  firstAskAfterDays: 1,
  /** リマインドの間隔と回数 */
  remindAfterDays: 7,
  maxReminders: 1,
  /** 本文の文字数 */
  minChars: 10,
  maxChars: 1000,
  /** 投稿後に本人が直せる期間 */
  editableDays: 30,
};

export type ReviewTarget = 'buymo' | 'shop' | 'franchise';
export type ReviewEligibility = { ok: boolean; reason?: string; reminder?: boolean };

export function canAskReview(o: { completedAt?: Date; now: Date; asked: number; reviewed: boolean; disputed?: boolean }): ReviewEligibility {
  if (!o.completedAt) return { ok: false, reason: '取引が完了していません' };
  if (o.reviewed) return { ok: false, reason: '口コミ済み' };
  if (o.disputed) return { ok: false, reason: '紛争・申立て中は依頼しない' };
  const days = (o.now.getTime() - o.completedAt.getTime()) / 86_400_000;
  if (o.asked === 0) return days >= REVIEW_RULES.firstAskAfterDays ? { ok: true } : { ok: false, reason: `完了から${REVIEW_RULES.firstAskAfterDays}日後に依頼` };
  if (o.asked <= REVIEW_RULES.maxReminders && days >= REVIEW_RULES.firstAskAfterDays + REVIEW_RULES.remindAfterDays * o.asked) return { ok: true, reminder: true };
  return { ok: false, reason: '依頼の回数の上限' };
}

/** Googleビジネスプロフィールの口コミ投稿リンク。プレイスIDが未設定なら null（ボタンを出さない）。 */
export function googleReviewUrl(placeId: string | null | undefined): string | null {
  if (!placeId || !/^[A-Za-z0-9_-]{10,}$/.test(placeId)) return null;
  return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;
}

export type ReviewDraft = { stars: number; body: string; target: ReviewTarget };
export function validateReview(r: ReviewDraft): string[] {
  const e: string[] = [];
  if (!Number.isInteger(r.stars) || r.stars < 1 || r.stars > 5) e.push('星は1〜5');
  const len = r.body.trim().length;
  if (len < REVIEW_RULES.minChars) e.push(`本文は${REVIEW_RULES.minChars}文字以上`);
  if (len > REVIEW_RULES.maxChars) e.push(`本文は${REVIEW_RULES.maxChars}文字まで`);
  if (/https?:\/\//.test(r.body)) e.push('URLは書けません');
  if (/\b0\d{1,4}-?\d{1,4}-?\d{3,4}\b/.test(r.body)) e.push('電話番号は書けません');
  return e;
}

/** 虚偽口コミを防ぐ仕組み（運用ルール） */
export const REVIEW_SAFEGUARDS = [
  '完了した取引の当事者だけが書ける（取引1件につき1件）',
  '店舗・BUYMOのスタッフは自分の店舗に書けない（同じ端末・同じ連絡先を検知）',
  '星の数で表示・非表示を選ばない。削除は規約違反（個人情報・誹謗中傷・無関係）のときだけ、理由を記録',
  '口コミに特典（値引き・ポイント）を付けない',
  '店舗は口コミに返信できる（1回・公開）',
  '「取引確認済み」の印を付ける',
];

/** 依頼の文面（取引の種類ごと） */
export const REVIEW_MESSAGES: Record<'kaitori' | 'direct_buyer' | 'direct_seller' | 'shop_buyer', { title: string; body: string }> = {
  kaitori: {
    title: 'お取引ありがとうございました',
    body: 'お車の名義変更とお振込みが完了しました。よろしければ、今回のお取引の感想をお聞かせください（任意・1分ほど）。いただいた声は、これからご利用になる方の参考とサービスの改善に使わせていただきます。',
  },
  direct_buyer: {
    title: '納車・名義変更が完了しました',
    body: 'お車はいかがですか。売主さんとのやり取りの感想をお聞かせください（任意）。評価は、他の方が安心して取引するための参考になります。',
  },
  direct_seller: {
    title: 'お取引が完了しました',
    body: 'お振込みが完了しました。購入者さんとのやり取りの感想をお聞かせください（任意）。',
  },
  shop_buyer: {
    title: 'ご購入ありがとうございました',
    body: '販売店の対応はいかがでしたか。よろしければ、販売店ページへの口コミをお願いします（任意）。',
  },
};
