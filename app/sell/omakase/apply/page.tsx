import type { Metadata } from 'next';
import { SITE_BASE } from '@/lib/seo';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { ApplyForm, type ApplyMember } from '@/components/ops-core/ApplyForm';
import { PREFECTURES } from '@/lib/constants';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'おまかせ出品のお申込み',
  description: 'おまかせ出品のお申込みフォームです。お車の情報と売りたい時期を送るだけで、担当者からご連絡します。',
  alternates: { canonical: `${SITE_BASE}/sell/omakase/apply` },
};

async function currentMember(): Promise<ApplyMember | null> {
  try {
    const db = await createClient();
    const { data: { user } } = await db.auth.getUser();
    if (!user) return null;
    const { data } = await db.from('profiles').select('display_name, prefecture').eq('id', user.id).maybeSingle();
    const p = data as { display_name: string | null; prefecture: string | null } | null;
    const name = p?.display_name && p.display_name !== '名無しユーザー' ? p.display_name : '';
    const email = user.email && !user.email.endsWith('@line.noreply.buymo.me') ? user.email : ''; // LINE会員の仮のメールは出さない
    return { label: name || email || 'BUYMO会員', name, email, phone: user.phone ? `+${user.phone.replace(/^\+/, '')}`.replace(/^\+81/, '0') : '', prefecture: PREFECTURES.includes(p?.prefecture ?? '') ? p!.prefecture! : '' };
  } catch { return null; } // 読めなくても申し込みはできる
}

export default async function OmakaseApplyPage() {
  const member = await currentMember();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Breadcrumbs items={[{ name: 'ホーム', url: `${SITE_BASE}/` }, { name: 'おまかせ出品', url: `${SITE_BASE}/sell/omakase` }, { name: 'お申込み', url: `${SITE_BASE}/sell/omakase/apply` }]} />
      <div>
        <h1 className="text-2xl font-black text-navy-800">おまかせ出品のお申込み</h1>
        <p className="mt-2 text-sm text-slate-600">お車の情報と売りたい時期を送るだけで、担当者から出品の進め方をご案内します。</p>
      </div>
      <ApplyForm kind="omakase" mode="live" member={member} />
      <p className="text-sm text-slate-600">お電話でのご相談：050-1721-5674 ／ 080-6318-3532</p>
    </div>
  );
}
