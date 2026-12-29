// おまかせ出品の申込と、会員・受付（inquiries）・出品（listings）のつながり。DBには触らない関数だけ。
// つながりは ops_applications.detail（jsonb）の user_id・listing_id に持つ（表の変更はいらない）。
import type { Application, OmakaseStatus } from '@/lib/ops-core/types';
import type { ListingStatus } from '@/lib/types';

export type OmakaseApp = Pick<Application, 'id' | 'no' | 'kind' | 'status' | 'name' | 'phone' | 'email' | 'vehicle' | 'detail' | 'created_at' | 'updated_at'>;
export const OMAKASE_COLS = 'id, no, kind, status, name, phone, email, vehicle, detail, created_at, updated_at';

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const uuidOf = (v: unknown) => (typeof v === 'string' && v.length === 36 && UUID.test(v) ? v.toLowerCase() : null);
export const omakaseUserId = (a: Pick<OmakaseApp, 'detail'>) => uuidOf(a.detail?.user_id);
export const omakaseListingId = (a: Pick<OmakaseApp, 'detail'>) => uuidOf(a.detail?.listing_id);
/** 出品のURLまたはIDから、出品IDを取り出す */
export const parseListingId = (v: string) => UUID.exec(v)?.[0].toLowerCase() ?? null;

type LeadContact = { user_id?: string | null; phone_norm: string | null; email_norm?: string | null; refs: { table: string; id: string | null }[] | null };

/**
 * 受付（inquiries）の会員を、申込の会員とみなしてよいか。
 * 受付は電話かメールの一方が同じだけでもまとまるため、メールが両方あるときはメールの一致を求める（家族などの別人に見せない）。
 */
export function sameOwner(a: Pick<OmakaseApp, 'id' | 'phone' | 'email'>, l: LeadContact): boolean {
  if (!(l.refs ?? []).some((r) => r.table === 'ops_applications' && r.id === a.id)) return false;
  if (a.email && l.email_norm) return a.email === l.email_norm;
  return !!a.phone && a.phone === l.phone_norm;
}

/** この会員（または確認済みメールの持ち主）の申込か。ほかの会員に紐付け済みのものは含めない */
export function ownsOmakase(a: OmakaseApp, who: { userId?: string | null; email?: string | null }, leads: LeadContact[]): boolean {
  const linked = omakaseUserId(a);
  if (linked && who.userId) return linked === who.userId;
  if (who.email && a.email === who.email) return true;
  if (who.userId) return leads.some((l) => l.user_id === who.userId && sameOwner(a, l));
  return !a.email && !linked && leads.some((l) => !!who.email && l.email_norm === who.email && sameOwner(a, l));
}

export const OMAKASE_STEPS = ['受付', '内容の確認中', '出品の準備中', '掲載中', '成約', '完了'] as const;
const VIEW: Record<OmakaseStatus, [number, string]> = {
  new: [0, 'お申し込みを受け付けました。担当者が内容を確認しています。'],
  reviewing: [1, '担当者がお車の情報とご希望を確認しています。メールまたはお電話でご連絡します。'],
  preparing: [2, '出品ページを準備しています。写真や情報の追加をお願いすることがあります。'],
  listed: [3, 'お車を掲載しています。お問い合わせが入りましたらご連絡します。'],
  sold: [4, '買い手が決まりました。契約と引渡しの手続きをご案内します。'],
  completed: [5, 'お取引が完了しました。ありがとうございました。'],
  withdrawn: [-1, 'お申し込みは取下げになりました。'],
  rejected: [-1, '今回はお受けできませんでした。くわしくは担当者へお問い合わせください。'],
};
export function omakaseView(status: string): { step: number; stage: string; text: string } {
  const [step, text] = VIEW[status as OmakaseStatus] ?? VIEW.new;
  return { step, text, stage: step < 0 ? (status === 'rejected' ? 'お受けできない' : '取下げ') : OMAKASE_STEPS[step] };
}

export const omakaseCar = (a: Pick<OmakaseApp, 'vehicle'>) => [a.vehicle?.maker, a.vehicle?.model, a.vehicle?.year ? `${a.vehicle.year}年` : ''].filter(Boolean).join(' ') || 'お車';

export type OmakaseListing = { id: string; title: string; status: ListingStatus; seller_id: string };
export const LISTING_LABEL: Record<ListingStatus, string> = { active: '公開中', reserved: '商談中', sold: '売約済み', draft: '非公開（準備中）', closed: '取り下げ' };
/** お客様に見せる出品ページ（公開しているものだけ） */
export const publicListingUrl = (l: Pick<OmakaseListing, 'id' | 'status'> | null | undefined) => (l && ['active', 'reserved', 'sold'].includes(l.status) ? `/listings/${l.id}` : null);
