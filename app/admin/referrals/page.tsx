import { createServiceClient } from '@/lib/supabase/service';
import { BulkDeleteBar, BulkPick } from '@/components/BulkDelete';
import { formatDate } from '@/lib/format';
import {
  REFERRAL_STATUS_LABEL, DEAL_KIND_LABEL, REFERRED_BENEFITS, REFERRER_REWARD, isMissingTable, type ReferralStatus,
} from '@/lib/referral';
import { markReferralCompleted, markReferralRewarded, cancelReferral } from './actions';

export const dynamic = 'force-dynamic';

type Row = {
  id: string; referrer_id: string; referred_user_id: string; code: string; status: ReferralStatus;
  deal_kind: string | null; deal_note: string | null; referred_benefit: string | null; created_at: string; completed_at: string | null;
};

export default async function AdminReferralsPage() {
  const svc = createServiceClient();
  const { data, error } = await svc.from('referrals').select('*').order('created_at', { ascending: false }).limit(300);
  const notReady = isMissingTable(error);
  const rows = (data ?? []) as Row[];

  const ids = Array.from(new Set(rows.flatMap((r) => [r.referrer_id, r.referred_user_id])));
  const referred = rows.map((r) => r.referred_user_id);
  const [{ data: profs }, { data: appr }, { data: esc }] = await Promise.all([
    ids.length ? svc.from('profiles').select('id, display_name').in('id', ids) : Promise.resolve({ data: [] }),
    referred.length ? svc.from('appraisal_requests').select('user_id, status').in('user_id', referred) : Promise.resolve({ data: [] }),
    referred.length ? svc.from('escrow_transactions').select('buyer_id, seller_id, status').or(`buyer_id.in.(${referred.join(',')}),seller_id.in.(${referred.join(',')})`) : Promise.resolve({ data: [] }),
  ]);
  const name = new Map(((profs ?? []) as { id: string; display_name: string | null }[]).map((p) => [p.id, p.display_name ?? '（名前なし）']));
  const signals = (uid: string) => {
    const a = ((appr ?? []) as { user_id: string }[]).filter((x) => x.user_id === uid).length;
    const e = ((esc ?? []) as { buyer_id: string; seller_id: string; status: string }[]).filter((x) => (x.buyer_id === uid || x.seller_id === uid));
    const done = e.filter((x) => x.status === 'completed').length;
    return [a && `査定依頼 ${a}件`, e.length && `取引 ${e.length}件（完了 ${done}）`].filter(Boolean).join('・') || '取引なし';
  };
  const counts = (s: ReferralStatus) => rows.filter((r) => r.status === s).length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-black">紹介</h1>
        <p className="mt-1 text-sm text-slate-600">
          紹介された方の取引が完了したら「成約」にし、紹介した方へ{REFERRER_REWARD.toLocaleString('ja-JP')}円分のデジタルギフトを送ったら「特典を送った」を押します。
          紹介された方の特典（{Object.values(REFERRED_BENEFITS).join('／')}）は、取引の精算時に適用してください。
        </p>
      </div>
      {notReady && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <b>データベースの設定が必要です。</b> SQL Editor で <code className="mx-1 rounded bg-white px-1">supabase/migrations/20240802_referrals.sql</code> を実行してください。
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(['registered', 'completed', 'rewarded', 'cancelled'] as ReferralStatus[]).map((s) => (
          <div key={s} className="card p-3"><p className="text-xs font-bold text-slate-500">{REFERRAL_STATUS_LABEL[s]}</p><p className="text-2xl font-black tabular-nums">{counts(s)}</p></div>
        ))}
      </div>

      {rows.length === 0 && !notReady ? (
        <div className="card p-8 text-center text-sm text-slate-500">まだ紹介はありません。</div>
      ) : (
        <ul className="space-y-2">
          <BulkDeleteBar tableKey="referrals" total={rows.length} />
          {rows.map((r) => (
            <li key={r.id} className="card p-4">
              <BulkPick id={r.id} />
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="text-sm">
                  <p><b>{name.get(r.referrer_id)}</b> → <b>{name.get(r.referred_user_id)}</b><span className="ml-2 text-xs text-slate-400">コード {r.code}・{formatDate(r.created_at)}</span></p>
                  <p className="mt-0.5 text-xs text-slate-500">紹介された方の動き：{signals(r.referred_user_id)}</p>
                  {r.deal_kind && <p className="mt-0.5 text-xs text-slate-600">成約：{DEAL_KIND_LABEL[r.deal_kind]}{r.referred_benefit ? `／紹介された方の特典：${REFERRED_BENEFITS[r.referred_benefit as keyof typeof REFERRED_BENEFITS]}` : ''}{r.deal_note ? `／${r.deal_note}` : ''}</p>}
                </div>
                <span className="badge bg-slate-100 text-slate-700">{REFERRAL_STATUS_LABEL[r.status]}</span>
              </div>
              {r.status === 'registered' && (
                <form action={markReferralCompleted.bind(null, r.id)} className="mt-3 grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-[auto_auto_1fr_auto] sm:items-end">
                  <div><label className="label">成約の内容</label>
                    <select name="deal_kind" className="input">{Object.entries(DEAL_KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                  <div><label className="label">紹介された方の特典</label>
                    <select name="referred_benefit" className="input">{Object.entries(REFERRED_BENEFITS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                  <div><label className="label">メモ</label><input name="deal_note" className="input" placeholder="例）買取 CASE-000123" /></div>
                  <button className="btn-accent">成約にする</button>
                </form>
              )}
              <div className="mt-2 flex justify-end gap-2">
                {r.status === 'completed' && (
                  <form action={markReferralRewarded.bind(null, r.id)}><button className="btn-accent text-sm">特典を送った</button></form>
                )}
                {(r.status === 'registered' || r.status === 'completed') && (
                  <form action={cancelReferral.bind(null, r.id)}><button className="text-xs font-bold text-slate-500 hover:underline">対象外にする</button></form>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
