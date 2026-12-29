// 画面から呼ぶ操作の一覧（テストモードはブラウザ内、本番は /api/ops 経由でサーバーが同じ関数を呼ぶ）。
import { undecided } from './config';
import * as S from './service';
import type { Ctx } from './service';

export type Snapshot = Awaited<ReturnType<typeof snapshot>>;

export async function snapshot(c: Ctx, month: string) {
  const [applications, appEvents, notifications, partnersRaw, ledger, contracts, contractEvents, reviews, partnerEvents] = await Promise.all([
    c.store.list('ops_applications'), c.store.list('ops_application_events'), c.store.list('ops_notifications'), c.store.list('ops_partners'),
    c.store.list('ops_ledger'), c.store.list('ops_contracts'), c.store.list('ops_contract_events'), c.store.list('ops_reviews'), c.store.list('ops_partner_events'),
  ]);
  const settings = await S.getSettings(c);
  const partners = partnersRaw.map((p) => { const cls = S.classify(p, contracts); return { ...p, cls, perms: S.permissions(cls, p) }; });
  const byNew = <T extends { created_at?: string; at?: string }>(xs: T[]) => xs.sort((a, b) => (b.created_at ?? b.at ?? '').localeCompare(a.created_at ?? a.at ?? ''));
  return {
    month, mode: c.mode,
    applications: byNew(applications), appEvents: byNew(appEvents), notifications: byNew(notifications), partners, partnerEvents: byNew(partnerEvents),
    ledger: byNew(ledger), contracts: byNew(contracts), contractEvents: byNew(contractEvents), reviews: byNew(reviews),
    monthly: await S.monthlySummary(c, month), journal: await S.journal(c, month), settings, undecided: undecided(settings),
  };
}

type Args = Record<string, unknown>;
const str = (a: Args, k: string) => (typeof a[k] === 'string' ? (a[k] as string) : '');
const num = (a: Args, k: string) => (typeof a[k] === 'number' ? (a[k] as number) : Number(a[k]));

/** 管理の操作（管理者だけ） */
export const ADMIN_METHODS: Record<string, (c: Ctx, a: Args) => Promise<unknown>> = {
  snapshot: (c, a) => snapshot(c, str(a, 'month') || S.monthOf(c.now())),
  // 本番では、状態を変えたらその申込の通知をその場で送る（送れなくても状態の変更は成立。結果は通知タブに残る）
  setApplicationStatus: async (c, a) => {
    const app = await S.setApplicationStatus(c, str(a, 'id'), str(a, 'to') as never, str(a, 'note'));
    if (c.mode === 'live') await S.dispatch(c, app.id).catch((e) => console.error('[ops] 状況の通知に失敗:', e instanceof Error ? e.message : e));
    return app;
  },
  sendToPartner: (c, a) => S.sendToPartner(c, str(a, 'id'), str(a, 'partnerId')),
  dispatch: (c) => S.dispatch(c),
  createPartner: (c, a) => S.createPartner(c, { name: str(a, 'name'), kind: str(a, 'kind') === 'individual' ? 'individual' : 'shop', is_direct: a.is_direct === true, prefecture: str(a, 'prefecture') }),
  setScreening: (c, a) => S.setScreening(c, str(a, 'id'), str(a, 'screening') as never, str(a, 'note')),
  adjust: (c, a) => S.adjust(c, str(a, 'id'), str(a, 'reason')),
  applyUnitPrice: (c, a) => S.applyUnitPrice(c, str(a, 'month')),
  createContract: (c, a) => S.createContract(c, { type: str(a, 'type') as never, party_type: str(a, 'party_type') === 'application' ? 'application' : 'partner', party_id: str(a, 'party_id') }),
  sendContract: (c, a) => S.sendContract(c, str(a, 'id')),
  markSigned: (c, a) => S.markSigned(c, str(a, 'id'), { name: str(a, 'name'), sha256: str(a, 'sha256'), path: str(a, 'path') }),
  declineContract: (c, a) => S.declineContract(c, str(a, 'id'), str(a, 'note')),
  cancelContract: (c, a) => S.cancelContract(c, str(a, 'id'), str(a, 'note')),
  submitReview: (c, a) => S.submitReview(c, { application_id: str(a, 'application_id'), rating: num(a, 'rating'), body: str(a, 'body'), author_name: str(a, 'author_name') }),
  moderateReview: (c, a) => S.moderateReview(c, str(a, 'id'), str(a, 'status') as never, str(a, 'note')),
  replyReview: (c, a) => S.replyReview(c, str(a, 'id'), str(a, 'reply')),
  saveSettings: (c, a) => S.saveSettings(c, (a.form ?? {}) as Record<string, string>),
  ledgerCsv: (c, a) => S.ledgerCsv(c, str(a, 'month')),
  journalCsv: (c, a) => S.journalCsv(c, str(a, 'month')),
};

/** お客様の申込（だれでも） */
export const applyFromArgs = (c: Ctx, a: Args) => S.submitApplication(c, {
  kind: str(a, 'kind') === 'omakase' ? 'omakase' : 'kaitori',
  name: str(a, 'name'), phone: str(a, 'phone'), email: str(a, 'email'), prefecture: str(a, 'prefecture'), line_linked: false,
  vehicle: { maker: str(a, 'maker'), model: str(a, 'model'), year: a.year ? num(a, 'year') : null, mileage_km: a.mileage_km ? num(a, 'mileage_km') : null, note: str(a, 'note') },
  detail: { timing: str(a, 'timing'), wish: str(a, 'wish'), ...(str(a, 'user_id') ? { user_id: str(a, 'user_id') } : {}) },
  is_test: a.is_test === true, source: str(a, 'source') || 'web',
});
