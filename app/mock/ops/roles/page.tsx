import Link from 'next/link';
import { OpsFrame, OPS } from '@/components/OpsMock';
import { RoleSwitcher } from '@/components/ops/RoleMyPage';
import { CORE_KEYS, ROLES, ROLE_GROUP_LABEL, SECTION_LABEL } from '@/lib/ops/roles';

export const dynamic = 'force-static';
export const metadata = { title: '立場ごとのマイページの見え方（モック）｜BUYMO', robots: { index: false, follow: false } };

export default function RolesIndex() {
  return (
    <OpsFrame current={`${OPS}/roles`} title="立場ごとのマイページの見え方" lead="ログインした立場に合わせて、必要な大項目だけを出します。入口は1つ、最初の画面は「いま」と「次にやること」だけ。詳しい中身は大項目をタップして開きます。">
      <RoleSwitcher />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ROLES.map((r) => (
          <li key={r.key}>
            <Link href={`${OPS}/roles/${r.key}`} className="card card-accent flex h-full flex-col gap-1 p-4 hover:shadow-md">
              <span className="text-[11px] font-black text-slate-500">{ROLE_GROUP_LABEL[r.group]}</span>
              <span className="font-black text-navy-800">{r.label}</span>
              <span className="text-sm text-slate-600">{r.home.headline}</span>
              <span className="text-xs text-slate-400">{OPS}/roles/{r.key}</span>
            </Link>
          </li>
        ))}
      </ul>

      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">どの立場に、どの項目を出すか</h2>
        <p className="text-xs text-slate-500">●＝表示、—＝出さない。立場に固有の大項目（案件・出品・審査・請求・メディア管理など）は各画面で確認できます。</p>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white" data-matrix>
          <table className="min-w-[720px] w-full text-center text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="sticky left-0 bg-slate-50 px-2 py-2 text-left">立場</th>
                {CORE_KEYS.map((k) => <th key={k} className="px-2 py-2 font-bold">{SECTION_LABEL[k].replace(/（.*）/, '')}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ROLES.map((r) => (
                <tr key={r.key}>
                  <th scope="row" className="sticky left-0 bg-white px-2 py-2 text-left font-bold text-navy-800">{r.label}</th>
                  {CORE_KEYS.map((k) => <td key={k} className={r.sections[k] ? 'font-black text-leaf-700' : 'text-slate-300'} title={r.hidden[k] ?? ''}>{r.sections[k] ? '●' : '—'}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </OpsFrame>
  );
}
