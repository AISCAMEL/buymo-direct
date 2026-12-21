// 本人確認が済んでいない人の取引を止める判定（サーバー専用）。
// 買主・売主の両方が「運営の承認済み」でないと、取引の開始・入金に進めない。
// 運営が審査済みの加盟店が出した車は、売主側を確認済みとして扱う。
import { createServiceClient } from '@/lib/supabase/service';

type DB = ReturnType<typeof createServiceClient>;
export type KycStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export function kycBlockMessage(who: 'self' | 'other', status: KycStatus | null | undefined): string {
  if (who === 'other') return 'お相手の本人確認がまだ終わっていないため、お手続きに進めません。確認が終わるまでお待ちください。';
  if (status === 'pending') return '本人確認の審査中です。運営の確認が終わりしだい、お手続きに進めます。';
  if (status === 'rejected') return '本人確認の書類をもう一度ご提出ください。確認が終わると、お手続きに進めます。';
  return 'お手続きの前に、本人確認をお願いします。マイページの「本人確認」から書類をご提出ください。';
}

export async function kycStatusOf(svc: DB, userId: string): Promise<KycStatus> {
  const { data, error } = await svc.from('profiles').select('kyc_status').eq('id', userId).maybeSingle();
  if (error) throw new Error(`本人確認の状態を取得できません: ${error.message}`);
  return ((data as { kyc_status?: KycStatus } | null)?.kyc_status ?? 'unverified');
}

/** 売主が確認済みか。承認済みの加盟店の車なら、本人の書類がなくても確認済みとする。 */
export async function sellerVerified(svc: DB, sellerId: string, listingId: string): Promise<{ ok: boolean; status: KycStatus }> {
  const status = await kycStatusOf(svc, sellerId);
  if (status === 'verified') return { ok: true, status };
  const { data: l } = await svc.from('listings').select('dealer_id').eq('id', listingId).maybeSingle();
  const dealerId = (l as { dealer_id?: string | null } | null)?.dealer_id;
  if (!dealerId) return { ok: false, status };
  const { data: d } = await svc.from('dealers').select('status').eq('id', dealerId).maybeSingle();
  return { ok: (d as { status?: string } | null)?.status === 'approved', status };
}

/** 取引の両者が確認済みか。止める理由（viewer から見た言い方）か null を返す。 */
export async function dealKycBlock(
  svc: DB,
  p: { buyerId: string; sellerId: string; listingId: string; viewerId: string },
): Promise<{ message: string; self: boolean } | null> {
  const [buyer, seller] = await Promise.all([kycStatusOf(svc, p.buyerId), sellerVerified(svc, p.sellerId, p.listingId)]);
  const buyerOk = buyer === 'verified';
  const viewerIsBuyer = p.viewerId === p.buyerId;
  const selfOk = viewerIsBuyer ? buyerOk : seller.ok;
  if (!selfOk) return { self: true, message: kycBlockMessage('self', viewerIsBuyer ? buyer : seller.status) };
  if (!buyerOk || !seller.ok) return { self: false, message: kycBlockMessage('other', null) };
  return null;
}
