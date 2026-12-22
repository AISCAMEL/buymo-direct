'use client';

// 現車確認の正確な場所。売り手：承認・取消し・閲覧記録／買い手：承認後だけ「場所を見る」。
import { useState, useTransition } from 'react';
import dynamic from 'next/dynamic';
import { LocateFixed, MapPin } from 'lucide-react';
import { formatDateTime } from '@/lib/format';
import { ADDRESS_MAX, LOCATION_HOURS, NOTE_MAX, mapUrl, type LocationSummary, type RevealedLocation } from '@/lib/viewing-location';
import { approveLocation, revealLocation, revokeLocation } from '@/app/messages/[id]/location-actions';

const ViewingMap = dynamic(() => import('./ViewingMap').then((m) => m.ViewingMap), { ssr: false });
const FAILED = '通信に失敗しました。もう一度お試しください。';

export function ViewingLocationPanel({ appointmentId, isSeller, summary }: { appointmentId: string; isSeller: boolean; summary: LocationSummary | null }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const active = summary?.state === 'active';
  const run = (fn: () => Promise<{ error: string | null }>) => start(async () => {
    setError(null);
    try { setError((await fn()).error); } catch { setError(FAILED); }
  });

  return (
    <div className="card mt-3 p-4" data-testid="viewing-location">
      <h2 className="flex items-center gap-2 font-bold text-navy-800"><MapPin className="h-5 w-5 text-navy-500" aria-hidden="true" />現車確認の場所</h2>
      {isSeller
        ? <SellerView {...{ appointmentId, summary, active, pending, run, setError }} />
        : <BuyerView key={summary?.id} {...{ summary, active, pending, run }} />}
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-700">{error}</p>}
    </div>
  );
}

type Run = (fn: () => Promise<{ error: string | null }>) => void;

function SellerView({ appointmentId, summary, active, pending, run, setError }: {
  appointmentId: string; summary: LocationSummary | null; active: boolean; pending: boolean; run: Run; setError: (e: string | null) => void;
}) {
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  function locate() {
    setError(null);
    if (!navigator.geolocation) return setError('この端末では位置情報を使えません。住所だけで承認できます。');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); setLocating(false); },
      () => { setError('位置情報を取得できませんでした。住所だけで承認できます。'); setLocating(false); },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  if (active) {
    return (
      <div className="mt-2 space-y-3 text-sm text-slate-600">
        <p>買い手に表示中です（{formatDateTime(summary!.expiresAt)} まで）。</p>
        <p className="break-words rounded-lg bg-slate-50 px-3 py-2 font-bold text-slate-700">{summary!.own?.address}</p>
        <div>
          <p className="font-bold text-slate-700">買い手が見た記録</p>
          {summary!.own?.views.length
            ? <ul className="mt-1 space-y-0.5 text-xs">{summary!.own.views.map((v) => <li key={v}>{formatDateTime(v)}</li>)}</ul>
            : <p className="mt-1 text-xs">まだ見ていません。</p>}
        </div>
        <button type="button" disabled={pending} onClick={() => run(() => revokeLocation(appointmentId))} className="w-full rounded-lg border border-red-200 py-2 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-60">場所の表示を取り消す</button>
        <p className="text-xs text-slate-500">取り消すと、以後は見られなくなります。すでに見た内容を相手の記憶や控えから消すことはできません。</p>
      </div>
    );
  }
  return (
    <form className="mt-2 space-y-3" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(() => approveLocation(appointmentId, fd)); }}>
      <p className="text-sm text-slate-600">
        {summary?.state === 'revoked' && '前回の表示は取り消しました。'}
        {summary?.state === 'expired' && '前回の表示は期限が切れました。'}
        承認すると、この予定の買い手だけが期限まで場所を見られます。
      </p>
      <div>
        <label className="label" htmlFor="vl-address">住所・待ち合わせ場所</label>
        <input id="vl-address" name="address" required maxLength={ADDRESS_MAX} className="input" autoComplete="off" placeholder="例）〇〇市〇〇町1-2-3　〇〇モール北側駐車場" />
        <p className="mt-1 text-xs text-slate-500">自宅ではなく、人目のある公共の場所をおすすめします。</p>
      </div>
      <div>
        <button type="button" onClick={locate} disabled={locating || pending} className="btn-outline w-full"><LocateFixed className="h-4 w-4" />{locating ? '取得しています…' : '今いる場所を地図に付ける（任意）'}</button>
        {pos && <p className="mt-1 text-xs text-slate-600">今いる場所を付けます。待ち合わせ場所にいるときだけ使ってください。 <button type="button" onClick={() => setPos(null)} className="font-bold underline">外す</button></p>}
        <input type="hidden" name="lat" value={pos?.lat ?? ''} />
        <input type="hidden" name="lng" value={pos?.lng ?? ''} />
      </div>
      <div>
        <label className="label" htmlFor="vl-hours">表示する期限</label>
        <select id="vl-hours" name="hours" className="input" defaultValue={LOCATION_HOURS[0]}>
          {LOCATION_HOURS.map((h) => <option key={h} value={h}>予定の時刻の{h}時間後まで</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="vl-note">メモ（任意）</label>
        <input id="vl-note" name="note" maxLength={NOTE_MAX} className="input" autoComplete="off" placeholder="例）入口の近くでお待ちします" />
      </div>
      <button disabled={pending} className="btn-accent w-full disabled:opacity-60">{pending ? '処理中…' : '承認して場所を見せる'}</button>
    </form>
  );
}

function BuyerView({ summary, active, pending, run }: { summary: LocationSummary | null; active: boolean; pending: boolean; run: Run }) {
  const [loc, setLoc] = useState<RevealedLocation | null>(null);
  if (!active) {
    return (
      <p className="mt-2 text-sm text-slate-600">
        {summary?.state === 'expired' ? '場所の表示は期限が切れました。'
          : summary?.state === 'revoked' ? '売り手が場所の表示を取り消しました。訪問の前に、チャットで売り手に確認してください。'
          : '売り手が承認すると、ここに正確な場所が表示されます。承認の前に訪問しないでください。'}
      </p>
    );
  }
  return (
    <div className="mt-2 space-y-3 text-sm text-slate-600">
      {loc ? (
        <>
          <p className="break-words rounded-lg bg-slate-50 px-3 py-2 font-bold text-slate-700">{loc.address}</p>
          {loc.note && <p>メモ：{loc.note}</p>}
          {loc.lat != null && loc.lng != null && <ViewingMap lat={loc.lat} lng={loc.lng} />}
          <a href={mapUrl(loc)} target="_blank" rel="noopener noreferrer" className="btn-outline w-full"><MapPin className="h-4 w-4" />地図アプリで開く</a>
        </>
      ) : (
        <>
          <p>売り手が場所の表示を承認しました。見た日時は記録され、売り手に表示されます。</p>
          <button type="button" disabled={pending} className="btn-accent w-full disabled:opacity-60"
            onClick={() => run(async () => { const r = await revealLocation(summary!.id); if (r.location) setLoc(r.location); return r; })}>
            {pending ? '確認しています…' : '場所を見る'}
          </button>
        </>
      )}
      <p className="text-xs text-slate-500">{formatDateTime(summary!.expiresAt)} まで見られます。約束の日時以外の訪問と、ほかの人への共有は禁止です。昼間に、できれば同行者と伺ってください。</p>
    </div>
  );
}
