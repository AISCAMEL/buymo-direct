import { notFound } from 'next/navigation';
import { OpsFrame, OPS } from '@/components/OpsMock';
import { RoleMyPage, RoleSwitcher } from '@/components/ops/RoleMyPage';
import { ROLES, roleByKey } from '@/lib/ops/roles';

export const dynamic = 'force-static';
export const dynamicParams = false;
export function generateStaticParams() {
  return ROLES.map((r) => ({ role: r.key }));
}

type Params = Promise<{ role: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { role } = await params;
  const r = roleByKey(role);
  return { title: `マイページの見え方：${r?.label ?? ''}（モック）｜BUYMO`, robots: { index: false, follow: false } };
}

export default async function RolePage({ params }: { params: Params }) {
  const { role } = await params;
  const r = roleByKey(role);
  if (!r) notFound();
  return (
    <OpsFrame current={`${OPS}/roles`} title={`マイページ：${r.label}`} lead="入口は1つ。最初に「いま」と「次にやること」だけを出し、その下は大項目をタップで開きます。この立場に要らない項目は出しません。">
      <RoleSwitcher current={r.key} />
      <div className="mx-auto w-full max-w-2xl">
        <RoleMyPage role={r} />
      </div>
    </OpsFrame>
  );
}
