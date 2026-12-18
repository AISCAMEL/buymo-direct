import type { Metadata } from 'next';
import { SITE_BASE } from '@/lib/seo';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { ApplyForm } from '@/components/ops-core/ApplyForm';

export const metadata: Metadata = {
  title: 'おまかせ出品のお申込み',
  description: 'おまかせ出品のお申込みフォームです。お車の情報と売りたい時期を送るだけで、担当者からご連絡します。',
  alternates: { canonical: `${SITE_BASE}/sell/omakase/apply` },
};

export default function OmakaseApplyPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Breadcrumbs items={[{ name: 'ホーム', url: `${SITE_BASE}/` }, { name: 'おまかせ出品', url: `${SITE_BASE}/sell/omakase` }, { name: 'お申込み', url: `${SITE_BASE}/sell/omakase/apply` }]} />
      <div>
        <h1 className="text-2xl font-black text-navy-800">おまかせ出品のお申込み</h1>
        <p className="mt-2 text-sm text-slate-600">お車の情報と売りたい時期を送るだけで、担当者から出品の進め方をご案内します。</p>
      </div>
      <ApplyForm kind="omakase" mode="live" />
      <p className="text-sm text-slate-600">お電話でのご相談：050-1721-5674 ／ 080-6318-3532</p>
    </div>
  );
}
