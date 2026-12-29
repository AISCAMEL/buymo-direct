'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { adminContext, logAdminChange } from '@/lib/admin';
import { findConfirmedUserByEmail } from '@/app/admin/leads/issue-dealer';
import { createServiceClient } from '@/lib/supabase/service';
import { PREFECTURES } from '@/lib/constants';
import { yenOf } from '@/lib/yen';
import { looseNumber } from '@/lib/appraisal-input';
import { OMAKASE_COLS, omakaseListingId, omakaseUserId, parseListingId, sameOwner, type OmakaseApp } from '@/lib/omakase';
import { backfillOmakaseUsers, leadOfApp } from '@/lib/omakase-db';
import { afterOmakaseStatus } from '@/lib/omakase-status';
import { ADMIN_METHODS } from '@/lib/ops-core/rpc';
import { liveAllowed, liveCtx } from '@/lib/ops-core/live';
import type { Application } from '@/lib/ops-core/types';

const isId = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
type Ctx = NonNullable<Awaited<ReturnType<typeof adminContext>>>;
type Db = ReturnType<typeof createServiceClient>;

/** 管理者・本番だけ。結果（成功も失敗も）は画面の上に出す */
async function run(id: string | null, work: (ctx: Ctx, db: Db) => Promise<string>): Promise<never> {
  let r: string;
  try {
    const ctx = await adminContext();
    if (!ctx) throw new Error('管理者だけが操作できます');
    if (!liveAllowed()) throw new Error('この環境では本番データを操作しません');
    if (id !== null && !isId(id)) throw new Error('申込を確認できませんでした');
    r = `ok:${await work(ctx, createServiceClient())}`;
  } catch (e) { r = `ng:${e instanceof Error ? e.message : '処理できませんでした'}`; }
  for (const p of ['/admin/omakase', '/admin/inquiries', '/dashboard']) revalidatePath(p, 'layout');
  redirect(`/admin/omakase${id && isId(id) ? `/${id}` : ''}?r=${encodeURIComponent(r)}`);
}

async function loadApp(db: Db, id: string): Promise<OmakaseApp> {
  const { data, error } = await db.from('ops_applications').select(OMAKASE_COLS).eq('id', id).eq('kind', 'omakase').maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('申込が見つかりません');
  return data as unknown as OmakaseApp;
}

async function saveLink(db: Db, a: OmakaseApp, patch: Record<string, string>): Promise<void> {
  const { data, error } = await db.from('ops_applications').update({ detail: { ...a.detail, ...patch } }).eq('id', a.id).select('id');
  if (error || !data?.length) throw new Error(`保存できませんでした${error ? `：${error.message}` : ''}`);
}

export async function setOmakaseStatus(fd: FormData): Promise<void> {
  const id = String(fd.get('id') ?? '');
  await run(id, async (ctx, db) => {
    const before = await loadApp(db, id);
    const app = (await ADMIN_METHODS.setApplicationStatus(liveCtx('運営'), { id, to: String(fd.get('to') ?? ''), note: String(fd.get('note') ?? '') })) as Application;
    await afterOmakaseStatus(app);
    await logAdminChange(ctx, 'omakase.status', 'ops_application', id, { status: before.status }, { status: app.status }).catch(() => {});
    return '状態を変えました。お客様のマイページにも反映されています';
  });
}

/** 会員を紐付ける（確認済みのメールで探す） */
export async function linkOmakaseUser(fd: FormData): Promise<void> {
  const id = String(fd.get('id') ?? '');
  await run(id, async (ctx, db) => {
    const a = await loadApp(db, id);
    const hit = await findConfirmedUserByEmail(String(fd.get('email') ?? ''));
    if (!hit.ok) throw new Error(hit.error);
    const old = omakaseUserId(a);
    await saveLink(db, a, { user_id: hit.userId });
    const lead = await leadOfApp(id, db);
    if (lead && (!lead.user_id || lead.user_id === old) && sameOwner(a, lead)) await db.from('inquiries').update({ user_id: hit.userId }).eq('id', lead.id);
    await logAdminChange(ctx, 'omakase.link_user', 'ops_application', id, { user_id: old }, { user_id: hit.userId }).catch(() => {});
    return '会員を紐付けました';
  });
}

async function assertFree(db: Db, appId: string, listingId: string) {
  const { data, error } = await db.from('ops_applications').select('id, no').eq('detail->>listing_id', listingId).neq('id', appId).limit(1);
  if (error) throw new Error(error.message);
  if (data?.length) throw new Error(`この出品は、おまかせ出品 No.${(data[0] as { no: number }).no} に紐付いています`);
}

/** すでにある出品を紐付ける（URL または ID） */
export async function linkOmakaseListing(fd: FormData): Promise<void> {
  const id = String(fd.get('id') ?? '');
  await run(id, async (ctx, db) => {
    const a = await loadApp(db, id);
    const listingId = parseListingId(String(fd.get('listing') ?? ''));
    if (!listingId) throw new Error('出品ページのURLを入力してください');
    const { data, error } = await db.from('listings').select('id').eq('id', listingId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error('出品が見つかりません');
    await assertFree(db, id, listingId);
    await saveLink(db, a, { listing_id: listingId });
    await logAdminChange(ctx, 'omakase.link_listing', 'ops_application', id, { listing_id: omakaseListingId(a) }, { listing_id: listingId }).catch(() => {});
    return '出品を紐付けました';
  });
}

/** 申込から、お客様の名義の出品を非公開で作る（すでにあるときは内容を直す） */
export async function saveOmakaseListing(fd: FormData): Promise<void> {
  const id = String(fd.get('id') ?? '');
  await run(id, async (ctx, db) => {
    const a = await loadApp(db, id);
    const t = (k: string, n: number) => String(fd.get(k) ?? '').trim().slice(0, n);
    const year = looseNumber(t('year', 10)) || 0;
    const mileage = looseNumber(t('mileage_km', 15));
    const price = yenOf(fd.get('price'));
    const fields = { title: t('title', 100), maker: t('maker', 40), model: t('model', 60), year, mileage_km: mileage || 0, price: price || 0, prefecture: t('prefecture', 10), description: t('description', 5000) || null };
    if (!fields.title || !fields.maker || !fields.model) throw new Error('タイトル・メーカー・車種を入力してください');
    if (!Number.isInteger(year) || year < 1950 || year > new Date().getFullYear() + 1) throw new Error('年式は西暦で入力してください');
    if (t('mileage_km', 15) === '' || !Number.isInteger(mileage) || mileage! < 0 || mileage! > 2_000_000) throw new Error('走行距離を数字で入力してください');
    if (!price || !Number.isSafeInteger(price) || price < 1 || price > 2_000_000_000) throw new Error('価格を入力してください');
    if (!PREFECTURES.includes(fields.prefecture)) throw new Error('都道府県を選んでください');

    const cur = omakaseListingId(a);
    if (cur) {
      const { data: l, error } = await db.from('listings').select('id, title, price').eq('id', cur).maybeSingle();
      if (error) throw new Error(error.message);
      if (l) {
        const { data: ok, error: e2 } = await db.from('listings').update(fields).eq('id', cur).in('status', ['draft', 'active', 'closed']).select('id');
        if (e2) throw new Error(`出品を保存できませんでした：${e2.message}`);
        if (!ok?.length) throw new Error('商談中・売約済みの出品は編集できません');
        await logAdminChange(ctx, 'omakase.listing_update', 'listing', cur, l, fields).catch(() => {});
        return '出品の内容を保存しました';
      }
    }
    const userId = omakaseUserId(a);
    if (!userId) throw new Error('先に会員を紐付けてください（出品はお客様の名義で作ります）');
    const { data, error } = await db.from('listings').insert({ ...fields, seller_id: userId, status: 'draft', fee_rate: 0 }).select('id').single();
    if (error || !data) throw new Error(`出品を作れませんでした：${error?.message ?? ''}`);
    const listingId = (data as { id: string }).id;
    try { await saveLink(db, a, { listing_id: listingId }); }
    catch (e) { await db.from('listings').delete().eq('id', listingId); throw e; } // 申込につながらない出品を残さない
    await logAdminChange(ctx, 'omakase.listing_create', 'listing', listingId, null, { application_id: id, ...fields }).catch(() => {});
    return '出品を非公開で作りました。写真を追加してから公開してください';
  });
}

/** 出品の公開・非公開（商談中・売約済みは変えない） */
export async function publishOmakaseListing(fd: FormData): Promise<void> {
  const id = String(fd.get('id') ?? '');
  const to = fd.get('to') === 'active' ? 'active' : 'closed';
  await run(id, async (ctx, db) => {
    const listingId = omakaseListingId(await loadApp(db, id));
    if (!listingId) throw new Error('出品が紐付いていません');
    if (to === 'active') {
      const { count, error } = await db.from('listing_images').select('id', { count: 'exact', head: true }).eq('listing_id', listingId);
      if (error) throw new Error(error.message);
      if (!count) throw new Error('写真がありません。写真を追加してから公開してください');
    }
    const { data, error } = await db.from('listings').update({ status: to }).eq('id', listingId).in('status', to === 'active' ? ['draft', 'closed'] : ['active']).select('id');
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error('いまの出品の状態では変更できません');
    await logAdminChange(ctx, `listing.status.${to}`, 'listing', listingId, null, { application_id: id }).catch(() => {});
    revalidatePath(`/listings/${listingId}`);
    return to === 'active' ? '出品を公開しました。申込の状態も「掲載中」に進めてください' : '出品を非公開にしました';
  });
}

/** ブラウザから保存した写真を、出品に登録する（自分のフォルダに置いた写真だけ） */
export async function addOmakasePhotos(id: string, paths: string[]): Promise<{ error: string | null }> {
  const ctx = await adminContext();
  if (!ctx || !liveAllowed() || !isId(id)) return { error: '操作できませんでした' };
  try {
    const db = createServiceClient();
    const listingId = omakaseListingId(await loadApp(db, id));
    if (!listingId) return { error: '出品が紐付いていません' };
    const own = paths.filter((p) => typeof p === 'string' && p.startsWith(`${ctx.userId}/${listingId}/`) && !p.includes('..')).slice(0, 30);
    if (!own.length) return { error: '写真を確認できませんでした' };
    const { data: last } = await db.from('listing_images').select('sort_order').eq('listing_id', listingId).order('sort_order', { ascending: false }).limit(1);
    const from = ((last?.[0] as { sort_order: number } | undefined)?.sort_order ?? -1) + 1;
    const { error } = await db.from('listing_images').insert(own.map((p, i) => ({ listing_id: listingId, url: db.storage.from('listing-images').getPublicUrl(p).data.publicUrl, sort_order: from + i })));
    if (error) return { error: `写真を登録できませんでした：${error.message}` };
    await logAdminChange(ctx, 'omakase.photos', 'listing', listingId, null, { added: own.length }).catch(() => {});
    revalidatePath(`/admin/omakase/${id}`);
    return { error: null };
  } catch (e) { return { error: e instanceof Error ? e.message : '写真を登録できませんでした' }; }
}

export async function backfillOmakase(): Promise<void> {
  await run(null, async (ctx, db) => {
    const r = await backfillOmakaseUsers(db);
    await logAdminChange(ctx, 'omakase.backfill', 'ops_application', null, null, r).catch(() => {});
    return `既存の申込 ${r.linked}件に会員を紐付けました（会員が見つからない申込 ${r.left}件）`;
  });
}
