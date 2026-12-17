import Link from 'next/link';
import { OpsFrame, OPS } from '@/components/OpsMock';
import { RoleSwitcher } from '@/components/ops/RoleMyPage';
import { ROLES, ROLE_GROUP_LABEL } from '@/lib/ops/roles';
import { liveView, LIVE_FIXTURES } from '@/lib/ops/role-live';

export const dynamic = 'force-static';
export const metadata = { title: 'マイページのデータ連携（モック）｜BUYMO', robots: { index: false, follow: false } };

export default function LiveIndex() {
  return (
    <OpsFrame current={`${OPS}/live`} title="マイページのデータ連携（12の立場）" lead="DBの行の形をした見本データから、立場ごとのマイページを組み立てています。枠（出す項目）は「立場ごとの見え方」と同じで、中身（件数・状態・次にやること）がデータで変わります。本番のDBにはまだつないでいません。">
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ROLES.map((r) => {
          const f = LIVE_FIXTURES.find((x) => x.role === r.key)!;
          const v = liveView(f);
          const src = [f.case && '案件', f.partner && '事業者', f.ledger && '台帳', f.vehicles && '会計', f.aiCalls && 'AI電話', f.outbox && '通知', f.media && 'メディア', f.partners && '事業者一覧'].filter(Boolean).join('・');
          return (
            <li key={r.key}>
              <Link href={`${OPS}/live/${r.key}`} className="card card-accent flex h-full flex-col gap-1 p-4 hover:shadow-md">
                <span className="text-[11px] font-black text-slate-500">{ROLE_GROUP_LABEL[r.group]}</span>
                <span className="font-black text-navy-800">{r.label}</span>
                <span className="text-sm text-slate-600">{v.home.headline}</span>
                <span className="text-xs text-slate-400">つなぐデータ：{src}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <section className="card p-4 text-sm leading-relaxed">
        <h2 className="font-black text-navy-800">本番につなぐとき</h2>
        <ol className="mt-1 list-decimal pl-5">
          <li>提案中のテーブル（docs/setup/proposed/2026-12-17_ops_c_policy.sql）を承認後に本番DBへ適用。</li>
          <li>サーバー側で、ログインした人の行だけを読み（RLS）、同じ形のデータを作る。</li>
          <li>この画面と同じ組み立て（lib/ops/role-live.ts）でマイページを表示。</li>
        </ol>
      </section>
      <RoleSwitcher />
    </OpsFrame>
  );
}
