'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { liveCtx } from '@/lib/seller-journey/live';
import * as S from '@/lib/seller-journey/service';
import { parseBuyIntent, type Choice } from '@/lib/seller-journey/core';
import { isUuid } from '@/lib/appraisal-input';

/** ログイン中のお客様（担当者は isAdmin。お客様の操作は本人として扱わない） */
async function viewer(path: string): Promise<S.Viewer> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent(path)}`);
  const { data } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  return { id: user.id, isAdmin: (data as { role?: string } | null)?.role === 'admin', email: user.email ?? null };
}

function back(id: string, r: S.Result<unknown>, hash = ''): never {
  if (!isUuid(id)) redirect('/dashboard/appraisal');
  revalidatePath(`/dashboard/appraisal/${id}`);
  revalidatePath('/dashboard/appraisal');
  redirect(`/dashboard/appraisal/${id}?r=${r.ok ? 'ok' : encodeURIComponent(r.error)}${hash}`);
}

const idOf = (f: FormData) => String(f.get('id') ?? '');

export async function chooseAction(f: FormData) {
  const id = idOf(f);
  const choice = String(f.get('choice') ?? '') as Choice;
  if (!['challenge', 'buy_now', 'consult', 'decline'].includes(choice)) back(id, { ok: false, error: 'invalid' });
  back(id, await S.choose(await liveCtx(), await viewer(`/dashboard/appraisal/${id}`), id, choice));
}

/** お客様が写真をアップロードしたあとに登録（自社の保存先の URL だけ受け付ける） */
export async function addPhotoAction(id: string, url: string, caption: string): Promise<{ ok: boolean; error?: string }> {
  if (!isUuid(id) || typeof url !== 'string' || url.length > 500 || url.includes('..')) return { ok: false, error: 'invalid' };
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
  if (!base || !url.startsWith(`${base}/storage/v1/object/public/listing-images/appraisals/`)) return { ok: false, error: 'invalid' };
  const r = await S.addPhoto(await liveCtx(), await viewer(`/dashboard/appraisal/${id}`), id, { url, caption: String(caption ?? '').slice(0, 40) || null });
  revalidatePath(`/dashboard/appraisal/${id}`);
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

export async function agreeAction(f: FormData) {
  const id = idOf(f);
  if (f.get('confirm') !== 'on') back(id, { ok: false, error: 'confirm_required' });
  back(id, await S.agree(await liveCtx(), await viewer(`/dashboard/appraisal/${id}`), id, Number(f.get('version'))));
}

export async function guaranteeAction(f: FormData) {
  const id = idOf(f);
  back(id, await S.claimGuarantee(await liveCtx(), await viewer(`/dashboard/appraisal/${id}`), id, f.get('use') === 'yes'));
}

export async function stopAction(f: FormData) {
  const id = idOf(f);
  back(id, await S.stop(await liveCtx(), await viewer(`/dashboard/appraisal/${id}`), id, String(f.get('reason') ?? 'お客様のご都合')));
}

export async function buyIntentAction(f: FormData) {
  const id = idOf(f);
  const it = parseBuyIntent(Object.fromEntries(f.entries()));
  if (!it) back(id, { ok: false, error: 'invalid' }, '#buy');
  back(id, await S.registerBuyIntent(await liveCtx(), await viewer(`/dashboard/appraisal/${id}`), id, it!), '#buy');
}
