'use server';

import { yenOf } from '@/lib/yen';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { redirect } from 'next/navigation';
import { requireDealer } from '@/lib/dealer';
import { alertOps } from '@/lib/ops-alert';
import { createServiceClient } from '@/lib/supabase/service';
import { isMissingTable, KIND_LABEL, type SupportKind } from '@/lib/dealer-support';
import { getDealerAcademy, isLocked } from '@/lib/academy-server';

function toInt(v: FormDataEntryValue | null): number | null {
  const s = String(v ?? '').replace(/[^0-9]/g, '');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
function text(v: FormDataEntryValue | null): string | null {
  const s = String(v ?? '').trim();
  return s || null;
}

/** 本部への依頼（査定ジャッジ／立て替え申請）を送る。 */
export async function createSupportRequest(formData: FormData): Promise<void> {
  const { dealer, user } = await requireDealer();
  const kind = String(formData.get('kind')) as SupportKind;
  if (kind !== 'judge' && kind !== 'advance') return;
  const carName = text(formData.get('car_name'));
  if (!carName) redirect(`/dealer/support?tab=${kind}&error=car`);

  // 立て替え申請はアカデミーのステップ2修了が条件
  if (kind === 'advance' && isLocked(await getDealerAcademy(dealer.dealerId), 2)) redirect('/dealer/support?tab=advance&error=locked');

  const attachment = text(formData.get('attachment_url'));
  const svc = createServiceClient();
  const { error } = await svc.from('dealer_support_requests').insert({
    dealer_id: dealer.dealerId,
    user_id: user.id,
    kind,
    car_name: carName,
    maker: text(formData.get('maker')),
    model_year: toInt(formData.get('model_year')),
    mileage: toInt(formData.get('mileage')),
    customer_price: yenOf(formData.get('customer_price')),
    self_price: yenOf(formData.get('self_price')),
    requested_amount: kind === 'advance' ? yenOf(formData.get('requested_amount')) : null,
    sale_route: text(formData.get('sale_route')),
    expected_sale: yenOf(formData.get('expected_sale')),
    attachment_url: attachment && attachment.startsWith('https://') ? attachment : null,
    note: text(formData.get('note')),
  });
  if (error) redirect(`/dealer/support?tab=${kind}&error=${isMissingTable(error) ? 'setup' : 'save'}`);

  // 本部（管理者）に通知
  try {
    const { data: admins } = await svc.from('profiles').select('id').eq('role', 'admin');
    const rows = ((admins ?? []) as { id: string }[]).map((a) => ({
      user_id: a.id,
      type: 'system',
      title: `加盟店から${KIND_LABEL[kind]}が届きました`,
      body: `${carName}${kind === 'judge' ? '：営業時間内に返答してください' : '：審査してください'}`,
      link: '/admin/dealer-support',
    }));
    if (rows.length) await svc.from('notifications').insert(rows);
  } catch {
    /* 通知の失敗で依頼を止めない */
  }
  after(() => alertOps(`加盟店から${KIND_LABEL[kind]}が届きました`, [`車種：${carName}`], '/admin/dealer-support'));

  revalidatePath('/dealer/support');
  redirect(`/dealer/support?tab=${kind}&sent=1`);
}

/** 本部の返答前なら取り下げられる。 */
export async function withdrawSupportRequest(id: string): Promise<void> {
  const { dealer } = await requireDealer();
  const svc = createServiceClient();
  await svc
    .from('dealer_support_requests')
    .update({ status: 'withdrawn', updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('dealer_id', dealer.dealerId)
    .eq('status', 'pending');
  revalidatePath('/dealer/support');
}
