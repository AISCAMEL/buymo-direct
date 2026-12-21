import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { requireAdmin } from '@/lib/admin';
import { getPricingConfig } from '@/lib/settings';
import { createServiceClient } from '@/lib/supabase/service';
import { formatDateTime, formatYen } from '@/lib/format';
import { WarrantySimulator } from './WarrantySimulator';

export const dynamic = 'force-dynamic';

type Sub = { id: string; user_id: string; plan: string; months: number; price: number; starts_at: string; ends_at: string; status: string; created_at: string };
const PLAN_LABEL: Record<string, string> = { basic: 'ベーシック', standard: 'スタンダード', premium: 'プレミアム' };
const SUB_STATUS: Record<string, string> = { active: '保証有効', expired: '期限切れ', cancelled: 'キャンセル済み' };

export default async function AdminWarrantyPage() {
  await requireAdmin();
  const c = await getPricingConfig();
  const svc = createServiceClient();
  const { data, error } = await svc.from('warranty_subscriptions')
    .select('id, user_id, plan, months, price, starts_at, ends_at, status, created_at').order('created_at', { ascending: false }).limit(200);
  const subs = (data ?? []) as Sub[];
  const ids = Array.from(new Set(subs.map((s) => s.user_id)));
  const { data: ps } = ids.length ? await svc.from('profiles').select('id, display_name').in('id', ids) : { data: [] };
  const names = new Map(((ps ?? []) as { id: string; display_name: string | null }[]).map((p) => [p.id, p.display_name]));

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-6 w-6 text-navy-500" />
        <h1 className="text-2xl font-black">保証見積りの確認</h1>
      </div>
      <p className="text-sm text-slate-500">
        案件の条件を入力すると、お客様に提示される保証料（税込）を確認できます。国産・輸入車ともにPDF料金表に基づき自動計算します。
        現在の全体調整は <strong className="text-navy-700">{c.warrantyAdjustPercent >= 0 ? '+' : ''}{c.warrantyAdjustPercent}%</strong>
        （<Link href="/admin/settings" className="text-accent-600 underline">料金設定</Link>で変更）。
      </p>

      <WarrantySimulator adjustPercent={c.warrantyAdjustPercent} />

      <section className="space-y-3">
        <h2 className="font-black">マイページからの保証の申込（{subs.length}）</h2>
        {error ? (
          <p className="card p-4 text-sm text-red-600">申込を読み込めませんでした。時間をおいて開き直してください。</p>
        ) : subs.length === 0 ? (
          <p className="card p-6 text-center text-sm text-slate-500">申込はまだありません。</p>
        ) : subs.map((s) => (
          <div key={s.id} className="card p-4 text-sm">
            <p className="font-bold">{PLAN_LABEL[s.plan] ?? s.plan}・{s.months}ヶ月・{formatYen(s.price)}（{SUB_STATUS[s.status] ?? s.status}）</p>
            <p className="mt-1 text-slate-500">
              <Link href={`/users/${s.user_id}`} className="text-navy-700 hover:underline">{names.get(s.user_id) || '—'}</Link> ・ {s.starts_at} 〜 {s.ends_at} ・ 申込 {formatDateTime(s.created_at)}
            </p>
          </div>
        ))}
      </section>
    </div>
  );
}
