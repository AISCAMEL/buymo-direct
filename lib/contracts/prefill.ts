// 申込の内容から、契約書の下書きに入れる値を作る（本部の作成画面用）。
import type { Db } from '@/lib/contracts/service';
import type { ContractType, Fields } from '@/lib/contracts/templates';
import { franchiseInitialCosts } from '@/lib/pricing-config';
import { getPricingConfig } from '@/lib/settings';

export type Prefill = { fields: Fields; email: string; userId: string | null; note: string | null; label: string | null };
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));

export async function prefillFrom(db: Db, type: ContractType, ref: string | null): Promise<Prefill> {
  const out: Prefill = { fields: {}, email: '', userId: null, note: null, label: null };
  if (type === 'kaitori') out.fields.deposit = '0';
  if (type === 'franchise') {
    const c = await getPricingConfig();
    const i = franchiseInitialCosts(c);
    Object.assign(out.fields, { joining_fee_incl: s(i.joining), training_fee_incl: s(i.training), support_fee_incl: s(i.support), deposit: s(i.deposit), monthly: s(c.membershipMonthlyFee + c.franchiseSystemFee) });
  }
  const m = /^(inquiries|dealer_leads):([0-9a-f-]{36})$/i.exec(ref ?? '');
  if (!m) return out;
  if (m[1] === 'inquiries') {
    const { data } = await db.from('inquiries').select('case_id, name, email_norm, user_id, summary').eq('id', m[2]).maybeSingle();
    if (!data) return out;
    if (type === 'kaitori') out.fields.seller_name = s(data.name); else out.fields.rep = s(data.name);
    return { ...out, email: s(data.email_norm), userId: data.user_id ?? null, note: data.summary ?? null, label: `申込 ${s(data.case_id)}（${s(data.name)} 様）` };
  }
  const { data } = await db.from('dealer_leads').select('*').eq('id', m[2]).maybeSingle();
  if (!data) return out;
  if (type === 'kaitori') out.fields.seller_name = s(data.name); else out.fields.rep = s(data.name);
  return { ...out, email: s(data.email), userId: data.user_id ?? null, note: data.message ?? null, label: `掲載店・加盟店の申込（${s(data.name)} 様）` };
}
