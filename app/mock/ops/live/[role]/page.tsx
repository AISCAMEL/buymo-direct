import { notFound } from 'next/navigation';
import { OpsFrame, OPS } from '@/components/OpsMock';
import { RoleMyPage } from '@/components/ops/RoleMyPage';
import { liveView, liveFixture, LIVE_ROLES } from '@/lib/ops/role-live';

export const dynamic = 'force-static';
export const dynamicParams = false;
export function generateStaticParams() {
  return LIVE_ROLES.map((role) => ({ role }));
}
type Params = Promise<{ role: string }>;
export async function generateMetadata({ params }: { params: Params }) {
  const { role } = await params;
  return { title: `データ連携のマイページ：${role}（モック）｜BUYMO`, robots: { index: false, follow: false } };
}

export default async function LiveRole({ params }: { params: Params }) {
  const { role } = await params;
  const f = liveFixture(role);
  if (!f) notFound();
  const v = liveView(f);
  return (
    <OpsFrame current={`${OPS}/live`} title={`データ連携：${v.label}`} lead="見本データ（DBの行の形）から組み立てたマイページです。実在のお客様・店舗ではありません。">
      <div className="mx-auto w-full max-w-2xl" data-live-role={role}>
        <RoleMyPage role={v} />
      </div>
    </OpsFrame>
  );
}
