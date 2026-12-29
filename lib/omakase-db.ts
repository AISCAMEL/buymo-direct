// おまかせ出品のつながりの読み書き（service role）。呼び出し元で本人または管理者の確認を済ませること。
import { createServiceClient } from '@/lib/supabase/service';
import { liveAllowed } from '@/lib/ops-core/env';
import { OMAKASE_COLS, omakaseListingId, omakaseUserId, ownsOmakase, sameOwner, type OmakaseApp, type OmakaseListing } from '@/lib/omakase';

type Db = ReturnType<typeof createServiceClient>;
export type OmakaseLead = { id: string; case_id: string | null; status: string; user_id: string | null; phone_norm: string | null; email_norm: string | null; refs: { table: string; id: string | null }[] | null };
const LEAD_COLS = 'id, case_id, status, user_id, phone_norm, email_norm, refs';

const orThrow = <T>(r: { data: T | null; error: { message: string } | null }, what: string): T | null => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
};

/** まだ会員が付いていない申込に会員を記録する（先に付いたものは変えない）。Preview は本番DBを共有しているため書かない */
export async function claimOmakase(apps: OmakaseApp[], userId: string, db: Db = createServiceClient()): Promise<number> {
  if (!liveAllowed()) return 0;
  let n = 0;
  for (const a of apps.filter((x) => !omakaseUserId(x))) {
    const { data, error } = await db.from('ops_applications').update({ detail: { ...a.detail, user_id: userId } }).eq('id', a.id).is('detail->>user_id', null).select('id');
    if (error) console.error('[omakase] 会員への紐付けに失敗:', error.message);
    n += data?.length ?? 0;
  }
  return n;
}

/** 本人の申込（会員IDか、確認済みメールで探す）。未紐付けのものは会員に紐付ける */
export async function omakaseAppsFor(who: { userId?: string | null; email?: string | null }, db: Db = createServiceClient()): Promise<{ apps: OmakaseApp[]; leads: OmakaseLead[] }> {
  const email = who.email?.trim().toLowerCase() || null;
  const none = Promise.resolve({ data: [] as unknown[], error: null });
  const apps = () => db.from('ops_applications').select(OMAKASE_COLS).eq('kind', 'omakase').order('created_at', { ascending: false }).limit(50);
  const leadsQ = () => db.from('inquiries').select(LEAD_COLS).order('created_at', { ascending: false }).limit(50);
  const [a1, a2, l1, l2] = await Promise.all([
    who.userId ? apps().eq('detail->>user_id', who.userId) : none,
    email ? apps().eq('email', email) : none,
    who.userId ? leadsQ().eq('user_id', who.userId) : none,
    email ? leadsQ().eq('email_norm', email) : none,
  ]);
  const leads = [...new Map([...(orThrow(l1, 'inquiries') ?? []), ...(orThrow(l2, 'inquiries') ?? [])].map((l) => [(l as OmakaseLead).id, l as OmakaseLead])).values()];
  const found = new Map([...(orThrow(a1, 'ops_applications') ?? []), ...(orThrow(a2, 'ops_applications') ?? [])].map((a) => [(a as OmakaseApp).id, a as OmakaseApp]));
  const rest = [...new Set(leads.flatMap((l) => (l.refs ?? []).filter((r) => r.table === 'ops_applications' && r.id && !found.has(r.id)).map((r) => r.id as string)))];
  if (rest.length) for (const a of (orThrow(await apps().in('id', rest), 'ops_applications') ?? []) as unknown as OmakaseApp[]) found.set(a.id, a);
  const mine = [...found.values()].filter((a) => ownsOmakase(a, { userId: who.userId, email }, leads)).sort((x, y) => y.created_at.localeCompare(x.created_at));
  if (who.userId) await claimOmakase(mine, who.userId, db);
  return { apps: mine, leads };
}

/** 申込に紐付いた出品（消えた出品は含まない） */
export async function listingsOfApps(apps: Pick<OmakaseApp, 'detail'>[], db: Db = createServiceClient()): Promise<Map<string, OmakaseListing>> {
  const ids = [...new Set(apps.map(omakaseListingId).filter((x): x is string => !!x))];
  if (!ids.length) return new Map();
  const rows = (orThrow(await db.from('listings').select('id, title, status, seller_id').in('id', ids), 'listings') ?? []) as OmakaseListing[];
  return new Map(rows.map((l) => [l.id, l]));
}

/** 申込が入っている受付（お問い合わせ番号 CS-／WB-） */
export async function leadOfApp(appId: string, db: Db = createServiceClient()): Promise<OmakaseLead | null> {
  const rows = orThrow(await db.from('inquiries').select(LEAD_COLS).contains('refs', JSON.stringify([{ table: 'ops_applications', id: appId }])).order('created_at', { ascending: false }).limit(1), 'inquiries');
  return ((rows ?? [])[0] as OmakaseLead | undefined) ?? null;
}

/**
 * 既存の申込の補完：会員が付いていない申込に、受付に記録済みの会員、または申込と同じ確認済みメールの会員を付ける。
 */
export async function backfillOmakaseUsers(db: Db = createServiceClient()): Promise<{ linked: number; left: number }> {
  const apps = ((orThrow(await db.from('ops_applications').select(OMAKASE_COLS).eq('kind', 'omakase').is('detail->>user_id', null).limit(1000), 'ops_applications') ?? []) as unknown as OmakaseApp[]);
  if (!apps.length) return { linked: 0, left: 0 };
  const byEmail = new Map<string, string>();
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`会員を確認できませんでした：${error.message}`);
    for (const u of data.users) if (u.email && u.email_confirmed_at) byEmail.set(u.email.toLowerCase(), u.id);
    if (data.users.length < 1000) break;
  }
  let linked = 0;
  for (const a of apps) {
    const lead = await leadOfApp(a.id, db);
    const userId = (lead?.user_id && sameOwner(a, lead) ? lead.user_id : null) ?? (a.email ? byEmail.get(a.email) : null) ?? null;
    if (!userId) continue;
    linked += await claimOmakase([a], userId, db);
    if (lead && !lead.user_id && sameOwner(a, lead)) await db.from('inquiries').update({ user_id: userId }).eq('id', lead.id).is('user_id', null);
  }
  return { linked, left: apps.length - linked };
}
