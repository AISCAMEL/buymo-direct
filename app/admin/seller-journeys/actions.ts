'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isAdminUser } from '@/lib/admin';
import { liveCtx } from '@/lib/seller-journey/live';
import * as S from '@/lib/seller-journey/service';
import { PRIVATE_CAPTIONS } from '@/lib/photo-guide';

async function staff(): Promise<S.Viewer | null> {
  if (!(await isAdminUser())) return null;
  const { data: { user } } = await (await createClient()).auth.getUser();
  return user ? { id: user.id, isAdmin: true, email: user.email ?? null } : null;
}

const num = (f: FormData, k: string) => { const n = Number(String(f.get(k) ?? '').replace(/[^0-9]/g, '')); return Number.isFinite(n) && n > 0 ? n : 0; };
const id = (f: FormData) => String(f.get('id') ?? '');

/** 結果を画面に返す（?r=…）。失敗も黙らない */
function done(appraisalId: string, r: S.Result<unknown>): never {
  revalidatePath(`/admin/seller-journeys/${appraisalId}`);
  revalidatePath('/admin/seller-journeys');
  redirect(`/admin/seller-journeys/${appraisalId}?r=${r.ok ? 'ok' : encodeURIComponent(r.error)}`);
}

export async function presentOfferAction(f: FormData) {
  const v = await staff(); if (!v) return;
  const r = await S.presentOffer(await liveCtx(), v, {
    appraisalId: id(f), buyPrice: num(f, 'buy'), listPrice: num(f, 'list'), guaranteePrice: num(f, 'guarantee'), pilot: f.get('pilot') !== 'off',
  });
  revalidatePath('/admin/appraisals');
  done(id(f), r);
}

export async function importPhotosAction(f: FormData) {
  const v = await staff(); if (!v) return;
  done(id(f), await S.importAppraisalPhotos(await liveCtx(), v, id(f), PRIVATE_CAPTIONS));
}

export async function addStaffPhotoAction(f: FormData) {
  const v = await staff(); if (!v) return;
  // 代理登録は、お客様から写真を受け取って登録してよいとの了承を得てから（チェック必須）
  if (f.get('consent') !== 'on') done(id(f), { ok: false, error: 'consent_required' });
  const url = String(f.get('url') ?? '').trim();
  if (!/^https:\/\/[^\s]+$/.test(url) || url.length > 500) done(id(f), { ok: false, error: 'invalid_url' });
  const c = await liveCtx();
  const r = await S.addPhoto(c, v, id(f), { url, caption: String(f.get('caption') ?? '') || null });
  if (r.ok) await c.repo.addEvent(r.value!.id, 'staff_photo_consent', 'staff', v.id, { via: String(f.get('via') ?? '') });
  done(id(f), r);
}

export async function reviewPhotoAction(f: FormData) {
  const v = await staff(); if (!v) return;
  const review = f.get('review') === 'rejected' ? 'rejected' : 'approved';
  done(id(f), await S.reviewPhoto(await liveCtx(), v, id(f), String(f.get('url') ?? ''), review, String(f.get('caption') ?? '') || null));
}

export async function presentTermsAction(f: FormData) {
  const v = await staff(); if (!v) return;
  done(id(f), await S.presentTerms(await liveCtx(), v, id(f), num(f, 'list') || undefined));
}

export async function startListingAction(f: FormData) {
  const v = await staff(); if (!v) return;
  const listingId = String(f.get('listing_id') ?? '').trim();
  done(id(f), await S.startListing(await liveCtx(), v, id(f), /^[0-9a-f-]{36}$/i.test(listingId) ? listingId : null));
}

export async function markSoldAction(f: FormData) {
  const v = await staff(); if (!v) return;
  done(id(f), await S.markSold(await liveCtx(), v, id(f)));
}

export async function stopAction(f: FormData) {
  const v = await staff(); if (!v) return;
  done(id(f), await S.stop(await liveCtx(), v, id(f), String(f.get('reason') ?? '')));
}

export async function updateCareAction(f: FormData) {
  const v = await staff(); if (!v) return;
  const next = String(f.get('next') ?? '');
  done(id(f), await S.updateCare(await liveCtx(), v, id(f), {
    nextContactAt: next ? new Date(`${next}T09:00:00+09:00`).toISOString() : null,
    stats: { views: num(f, 'views'), inquiries: num(f, 'inquiries'), offers: num(f, 'offers') },
    assignee: v.id,
  }));
}

/** 社内テスト（本番DB・偽物の送り先・自分のアカウント）。結果は一覧画面に出す */
export async function selfTestAction() {
  const v = await staff(); if (!v) return;
  const { runSelfTest } = await import('@/lib/seller-journey/selftest');
  const r = await runSelfTest(v.id);
  const enc = Buffer.from(JSON.stringify(r)).toString('base64url');
  redirect(`/admin/seller-journeys?test=${enc}`);
}
