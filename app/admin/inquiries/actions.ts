'use server';

import { revalidatePath } from 'next/cache';
import { isAdminUser } from '@/lib/admin';
import { liveDeps, resendJob, setLeadStatus } from '@/lib/leads/pipeline';
import { retryAuditFailure } from '@/lib/leads/audit';
import type { LeadStatus } from '@/lib/leads/types';

const VALID: LeadStatus[] = ['new', 'contacted', 'in_review', 'quoted', 'won', 'lost', 'closed'];

export async function setInquiryStatus(formData: FormData): Promise<void> {
  if (!(await isAdminUser())) return;
  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '') as LeadStatus;
  if (!id || !VALID.includes(status)) return;
  await setLeadStatus(id, status, await liveDeps());
  revalidatePath('/admin/inquiries');
}

export async function resendInquiryJob(formData: FormData): Promise<void> {
  if (!(await isAdminUser())) return;
  const id = String(formData.get('id') ?? '');
  if (id) await resendJob(id, await liveDeps());
  revalidatePath('/admin/inquiries');
}

export async function resendAuditFailure(formData: FormData): Promise<void> {
  if (!(await isAdminUser())) return;
  const id = String(formData.get('id') ?? '');
  if (id) await retryAuditFailure(id, await liveDeps());
  revalidatePath('/admin/inquiries');
}
