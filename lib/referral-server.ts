// 紹介の仕組み（サーバー専用）。
import { createServiceClient } from '@/lib/supabase/service';
import { canClaim, isMissingTable, makeReferralCode, normalizeCode } from '@/lib/referral';

/** 会員の紹介コードを取得（なければ作る）。テーブル未作成なら null */
export async function getOrCreateCode(userId: string): Promise<string | null> {
  const svc = createServiceClient();
  const { data, error } = await svc.from('referral_codes').select('code').eq('user_id', userId).maybeSingle();
  if (error) return null;
  if (data) return (data as { code: string }).code;
  for (let i = 0; i < 5; i++) {
    const code = makeReferralCode();
    const { error: insErr } = await svc.from('referral_codes').insert({ user_id: userId, code });
    if (!insErr) return code;
    if (isMissingTable(insErr)) return null;
    // コードの重複・同時作成 → 取り直す
    const { data: again } = await svc.from('referral_codes').select('code').eq('user_id', userId).maybeSingle();
    if (again) return (again as { code: string }).code;
  }
  return null;
}

/** コードから紹介者を探す */
export async function findReferrer(code: string): Promise<{ userId: string; name: string | null } | null> {
  const c = normalizeCode(code);
  if (!c) return null;
  const svc = createServiceClient();
  const { data } = await svc.from('referral_codes').select('user_id').eq('code', c).maybeSingle();
  const userId = (data as { user_id?: string } | null)?.user_id;
  if (!userId) return null;
  const { data: p } = await svc.from('profiles').select('display_name').eq('id', userId).maybeSingle();
  return { userId, name: (p as { display_name?: string | null } | null)?.display_name ?? null };
}

export type ClaimResult = 'ok' | 'invalid' | 'self' | 'already' | 'too_old' | 'unavailable';

/** 紹介を記録する（紹介された本人として） */
export async function claimReferral(user: { id: string; created_at: string }, code: string): Promise<ClaimResult> {
  const ref = await findReferrer(code);
  if (!ref) return 'invalid';
  if (ref.userId === user.id) return 'self';
  const svc = createServiceClient();
  const { data: existing, error } = await svc.from('referrals').select('id').eq('referred_user_id', user.id).maybeSingle();
  if (error) return 'unavailable';
  if (!canClaim({ referrerId: ref.userId, userId: user.id, userCreatedAt: user.created_at, alreadyReferred: !!existing })) {
    return existing ? 'already' : 'too_old';
  }
  const { error: insErr } = await svc.from('referrals').insert({
    referrer_id: ref.userId,
    referred_user_id: user.id,
    code: normalizeCode(code),
  });
  return insErr ? (isMissingTable(insErr) ? 'unavailable' : 'already') : 'ok';
}

/** 表示用：名前をイニシャル風に伏せる（例：山田太郎 → 山●●●） */
export function maskName(name: string | null | undefined): string {
  const n = (name ?? '').trim();
  if (!n) return '会員';
  return n.slice(0, 1) + '●'.repeat(Math.min(3, Math.max(1, n.length - 1)));
}
