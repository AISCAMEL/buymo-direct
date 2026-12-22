// 現車確認の場所の読み書き（サーバー側）。Supabase のクライアントは引数で受け取る（テストで差し替えられるように）。
import { locationState, parseLocationInput, type LocationInput, type LocationSummary, type RevealedLocation, type ViewingLocationRow } from '@/lib/viewing-location';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;
type Fail = { ok: false; error: string };
type Appt = { id: string; conversation_id: string; buyer_id: string; seller_id: string; status: string; confirmed_slot: string | null };

const NOT_FOUND = '予定が見つからないか、操作する権限がありません。';
const FAILED = '処理できませんでした。時間をおいてもう一度お試しください。';

async function getAppt(db: Db, id: string): Promise<Appt | null> {
  const { data } = await db.from('appointments').select('id, conversation_id, buyer_id, seller_id, status, confirmed_slot').eq('id', id).maybeSingle();
  return data ?? null;
}
async function isBlocked(db: Db, a: string, b: string): Promise<boolean> {
  const { data, error } = await db.rpc('is_blocked_between', { a, b });
  return !!error || data === true; // 確かめられないときは見せない
}

/** 売り手が、確定した予定について場所の表示を承認する。前の承認は取り消して置きかえる。 */
export async function approveViewingLocation(db: Db, userId: string, appointmentId: string, input: LocationInput, now = Date.now()): Promise<{ ok: true; appt: Appt } | Fail> {
  const appt = await getAppt(db, appointmentId);
  if (!appt || appt.seller_id !== userId) return { ok: false, error: NOT_FOUND };
  if (appt.status !== 'confirmed' || !appt.confirmed_slot) return { ok: false, error: '日程が確定してから承認できます。' };
  if (await isBlocked(db, appt.seller_id, appt.buyer_id)) return { ok: false, error: 'ブロック中の相手には場所を見せられません。' };
  const parsed = parseLocationInput(input, appt.confirmed_slot, now);
  if (!parsed.ok) return parsed;
  if (!(await revokeForAppointment(db, appt.id, now))) return { ok: false, error: FAILED };
  const { error } = await db.from('viewing_locations').insert({
    ...parsed.value, conversation_id: appt.conversation_id, appointment_id: appt.id, seller_id: appt.seller_id, buyer_id: appt.buyer_id,
  });
  if (error) {
    console.error('[viewing-location] 承認の保存に失敗:', error.message);
    return { ok: false, error: FAILED };
  }
  return { ok: true, appt };
}

/** 有効な承認を取り消す。住所と位置も消す（記録として残すのは時刻と閲覧の履歴だけ）。 */
export async function revokeForAppointment(db: Db, appointmentId: string, now = Date.now()): Promise<boolean> {
  const { error } = await db.from('viewing_locations')
    .update({ revoked_at: new Date(now).toISOString(), address: null, lat: null, lng: null, note: null })
    .eq('appointment_id', appointmentId).is('revoked_at', null);
  if (error) console.error('[viewing-location] 取消しに失敗:', error.message);
  return !error;
}

export async function revokeViewingLocation(db: Db, userId: string, appointmentId: string): Promise<{ ok: true; appt: Appt } | Fail> {
  const appt = await getAppt(db, appointmentId);
  if (!appt || appt.seller_id !== userId) return { ok: false, error: NOT_FOUND };
  return (await revokeForAppointment(db, appt.id)) ? { ok: true, appt } : { ok: false, error: FAILED };
}

/** 買い手に正確な場所を返す。閲覧の記録を残せたときだけ返す。 */
export async function revealViewingLocation(db: Db, userId: string, locationId: string, now = Date.now()): Promise<{ ok: true; location: RevealedLocation } | Fail> {
  const { data } = await db.from('viewing_locations').select('*').eq('id', locationId).maybeSingle();
  const loc = data as ViewingLocationRow | null;
  if (!loc || loc.buyer_id !== userId) return { ok: false, error: NOT_FOUND };
  const appt = await getAppt(db, loc.appointment_id);
  const state = locationState(loc, appt?.status, now);
  if (state !== 'active') return { ok: false, error: state === 'expired' ? '表示の期限が切れました。' : '売り手の承認が取り消されたか、予定がキャンセルされました。' };
  if (await isBlocked(db, loc.seller_id, loc.buyer_id)) return { ok: false, error: '現在、この場所は表示できません。' };
  const { error } = await db.from('viewing_location_views').insert({ location_id: loc.id, viewer_id: userId });
  if (error) {
    console.error('[viewing-location] 閲覧の記録に失敗:', error.message);
    return { ok: false, error: FAILED };
  }
  return { ok: true, location: { address: loc.address!, lat: loc.lat, lng: loc.lng, note: loc.note } };
}

/** 画面に出す状態。表がまだ無い・読めないときは enabled=false（欄ごと出さない）。 */
export async function loadLocationSummary(db: Db, userId: string, appointmentId: string, now = Date.now()): Promise<{ enabled: boolean; summary: LocationSummary | null }> {
  try {
    const appt = await getAppt(db, appointmentId);
    if (!appt || (appt.seller_id !== userId && appt.buyer_id !== userId)) return { enabled: false, summary: null };
    const { data, error } = await db.from('viewing_locations').select('*').eq('appointment_id', appointmentId).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (error) return { enabled: false, summary: null };
    const loc = data as ViewingLocationRow | null;
    if (!loc) return { enabled: true, summary: null };
    const summary: LocationSummary = { id: loc.id, state: locationState(loc, appt.status, now), expiresAt: loc.expires_at };
    if (appt.seller_id === userId) {
      const { data: views } = await db.from('viewing_location_views').select('viewed_at').eq('location_id', loc.id).order('viewed_at', { ascending: false }).limit(10);
      summary.own = { address: loc.address, views: (views ?? []).map((v: { viewed_at: string }) => v.viewed_at) };
    }
    return { enabled: true, summary };
  } catch {
    return { enabled: false, summary: null };
  }
}
