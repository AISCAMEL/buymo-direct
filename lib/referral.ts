// 紹介の仕組み：定義と小さな計算。クライアント/サーバー両用。

export const REF_COOKIE = 'buymo_ref';
export const REF_COOKIE_DAYS = 30;
/** 紹介として記録できるのは、登録から何日以内の会員か（既存会員の後付けを防ぐ） */
export const REF_CLAIM_WINDOW_DAYS = 30;

export const REFERRER_REWARD = 5000; // 紹介した人：成約1件ごとに5,000円分のデジタルギフト
export const REFERRED_BENEFITS = {
  bonus5000: '買取額に5,000円上乗せ',
  free_transfer: '名義変更代行の手数料が無料',
} as const;
export type ReferredBenefit = keyof typeof REFERRED_BENEFITS;

export type ReferralStatus = 'registered' | 'completed' | 'rewarded' | 'cancelled';
export const REFERRAL_STATUS_LABEL: Record<ReferralStatus, string> = {
  registered: '登録済み（取引待ち）',
  completed: '成約（特典の準備中）',
  rewarded: '特典を付与済み',
  cancelled: '対象外',
};
export const DEAL_KIND_LABEL: Record<string, string> = {
  buyback: '買取',
  purchase: '個人売買で購入',
  sale: '出品して売れた',
};

// 紛らわしい文字（0/O, 1/I/L）を使わない
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** 8文字の紹介コードを作る（rand は 0〜1 を返す関数。テスト用に差し替え可） */
export function makeReferralCode(rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 8; i++) s += ALPHABET[Math.floor(rand() * ALPHABET.length) % ALPHABET.length];
  return s;
}

/** 入力された紹介コードを正規化（大文字・空白除去）。形式外なら null */
export function normalizeCode(input: string | null | undefined): string | null {
  const c = String(input ?? '').toUpperCase().replace(/[\s-]/g, '');
  return /^[A-Z0-9]{6,12}$/.test(c) ? c : null;
}

/** 紹介として記録してよいか */
export function canClaim(opts: { referrerId: string; userId: string; userCreatedAt: string | Date; alreadyReferred: boolean; now?: Date }): boolean {
  if (opts.alreadyReferred) return false;
  if (opts.referrerId === opts.userId) return false;
  const created = new Date(opts.userCreatedAt).getTime();
  const now = (opts.now ?? new Date()).getTime();
  return now - created <= REF_CLAIM_WINDOW_DAYS * 86400000;
}

export function isMissingTable(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === '42P01' || err.code === 'PGRST205' || /does not exist|Could not find the table/i.test(err.message ?? '');
}
