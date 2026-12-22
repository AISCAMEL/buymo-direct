// 現車確認の正確な場所（住所・地図）。売り手が承認した予定についてだけ、期限まで買い手に見せる。
// データの読み書きはサーバー側（service role）だけ。この中の判定を必ず通す。

export const LOCATION_HOURS = [3, 12, 24] as const;
export const ADDRESS_MAX = 200;
export const NOTE_MAX = 200;

export type ViewingLocationRow = {
  id: string; conversation_id: string; appointment_id: string; seller_id: string; buyer_id: string;
  address: string | null; lat: number | null; lng: number | null; note: string | null;
  expires_at: string; revoked_at: string | null; created_at: string;
};
export type LocationState = 'active' | 'expired' | 'revoked' | 'cancelled';
export type RevealedLocation = { address: string; lat: number | null; lng: number | null; note: string | null };

/** 画面に渡す情報。買い手には住所を含めない（「場所を見る」を押したときにだけ、記録を残して返す）。 */
export type LocationSummary = {
  id: string; state: LocationState; expiresAt: string;
  /** 売り手だけ */
  own?: { address: string | null; views: string[] };
};

export function locationState(
  loc: Pick<ViewingLocationRow, 'expires_at' | 'revoked_at' | 'address'>,
  apptStatus: string | null | undefined,
  now: number = Date.now(),
): LocationState {
  if (loc.revoked_at || !loc.address) return 'revoked';
  if (apptStatus !== 'confirmed') return 'cancelled';
  const end = new Date(loc.expires_at).getTime();
  return Number.isFinite(end) && now < end ? 'active' : 'expired';
}

export type LocationInput = { address?: string; lat?: string; lng?: string; note?: string; hours?: string };

/** 売り手の入力の確認。期限は予定の時刻から数える。 */
export function parseLocationInput(input: LocationInput, confirmedSlot: string, now: number = Date.now()):
  | { ok: true; value: { address: string; lat: number | null; lng: number | null; note: string | null; expires_at: string } }
  | { ok: false; error: string } {
  const address = (input.address ?? '').trim();
  if (address.length < 5) return { ok: false, error: '住所や待ち合わせ場所を、買い手がたどり着けるように入力してください。' };
  if (address.length > ADDRESS_MAX) return { ok: false, error: `場所は${ADDRESS_MAX}文字までで入力してください。` };
  const note = (input.note ?? '').trim() || null;
  if (note && note.length > NOTE_MAX) return { ok: false, error: `メモは${NOTE_MAX}文字までで入力してください。` };
  const hours = Number(input.hours);
  if (!(LOCATION_HOURS as readonly number[]).includes(hours)) return { ok: false, error: '表示する期限を選んでください。' };
  const end = new Date(confirmedSlot).getTime() + hours * 3_600_000;
  if (!Number.isFinite(end) || end <= now) return { ok: false, error: '予定の日時を過ぎています。新しい日程を決めてから承認してください。' };

  let lat: number | null = null, lng: number | null = null;
  if (input.lat?.trim() || input.lng?.trim()) {
    lat = input.lat?.trim() ? Number(input.lat) : NaN;
    lng = input.lng?.trim() ? Number(input.lng) : NaN;
    // 日本の範囲だけ（位置の取り違え・でたらめな値を入れない）
    if (!(lat >= 20 && lat <= 46 && lng >= 122 && lng <= 154)) return { ok: false, error: '現在地が正しく取得できていません。取り直すか、位置情報なしで承認してください。' };
  }
  return { ok: true, value: { address, lat, lng, note, expires_at: new Date(end).toISOString() } };
}

/** 地図アプリで開くURL。位置情報があればその地点、なければ住所で探す。 */
export function mapUrl(l: Pick<RevealedLocation, 'address' | 'lat' | 'lng'>): string {
  const q = l.lat != null && l.lng != null ? `${l.lat},${l.lng}` : l.address;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}
