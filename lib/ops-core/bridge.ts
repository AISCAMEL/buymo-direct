// 既存の正式査定の受付から、運営データ（申込管理）にも記録する。本番で表が用意されているときだけ。
import 'server-only';
import { submitApplication, type Ctx } from './service';
import { liveAllowed, liveCtx } from './live';

export async function recordAppraisal(i: { name: string; phone: string | null; email: string | null; prefecture: string | null; maker: string; model: string; year: number | null; mileageKm: number | null; note: string | null; source: string }) {
  if (!liveAllowed()) return null;
  const c = liveCtx('お客様');
  if (!(await c.store.ready())) return null;
  // お客様への受付通知は既存の受付の仕組みが送るため、ここでは社内向けの記録だけにする
  const r = await submitApplication({ ...c, mode: 'test', transport: undefined }, {
    kind: 'kaitori', name: i.name, phone: i.phone ?? undefined, email: i.email ?? undefined, prefecture: i.prefecture ?? undefined,
    vehicle: { maker: i.maker, model: i.model || '—', year: i.year, mileage_km: i.mileageKm, note: i.note ?? undefined }, source: i.source,
  });
  if (!r.ok) return null;
  await markIntakeHandled(c, r.app.id);
  return r.app.no;
}

/** 受付の通知（お客様への受付・社内の新着）は既存の受付の仕組みが送るため、二重に送らないよう「送らない」にする */
export async function markIntakeHandled(c: Ctx, appId: string) {
  const ns = await c.store.list('ops_notifications', { ref_id: appId });
  for (const n of ns) {
    if ((n.template === 'received' || n.template === 'staff_new') && n.status === 'pending') {
      await c.store.update('ops_notifications', n.id, { status: 'skipped', last_error: '既存の受付の仕組みで送信' });
    }
  }
}
