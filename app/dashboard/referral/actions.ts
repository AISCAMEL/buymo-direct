'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { claimReferral } from '@/lib/referral-server';

/** 紹介された人が、紹介コードを手で入力する。 */
export async function enterReferralCode(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/dashboard/referral');
  const result = await claimReferral({ id: user.id, created_at: user.created_at }, String(formData.get('code') ?? ''));
  revalidatePath('/dashboard/referral');
  redirect(`/dashboard/referral?claim=${result}`);
}
