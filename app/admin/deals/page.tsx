import Link from 'next/link';
import { requireAdmin } from '@/lib/admin';
import { blockedMark } from '@/lib/leads/blocks';
import { SupabaseStore } from '@/lib/leads/store';
import { DEAL_STAGE_LABEL, NO_FACTS, buildDealView, type DealStage } from '@/lib/deal/core';
import { contractsForLeads } from '@/lib/deal/service';
import { parseInquiryResult } from '@/lib/leads/admin-result';

export const dynamic = 'force-dynamic';
export const metadata = { title: '契約・引渡し・支払い' };

const TABS: { key: string; label: string; stages: DealStage[] }[] = [
  { key: 'active', label: '進行中（契約〜支払い）', stages: ['contract', 'handover', 'payment'] },
  { key: 'contract', label: '契約', stages: ['contract'] },
  { key: 'handover', label: '引渡し', stages: ['handover'] },
  { key: 'payment', label: '支払い', stages: ['payment'] },
  { key: 'before', label: '査定・提示', stages: ['apply', 'quote'] },
  { key: 'done', label: '完了', stages: ['done'] },
];

export default async function AdminDealsPage({ searchParams }: { searchParams: Promise<{ tab?: string; r?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab) ?? TABS[0];
  const store = new SupabaseStore();
  const ready = await store.ready();
  const leads = ready ? (await store.listLeads(['new', 'contacted', 'in_review', 'quoted', 'won', 'closed'], 500)).filter((l) => l.kind === 'kaitori' && !blockedMark(l)) : [];
  const contracts = await contractsForLeads(leads).catch(() => new Map());
  const now = new Date();
  const all = leads.map((l) => ({ l, v: buildDealView(l, { ...NO_FACTS, contract: contracts.get(l.id) ?? null, identity: contracts.get(l.id)?.party?.identity_ok_at ? 'verified' : 'unverified' }, now) }));
  const late = (x: (typeof all)[number]) => (x.v.dues.some((d) => d.state === 'over') ? 0 : x.v.dues.some((d) => d.state !== 'ok') ? 1 : 2);
  const rows = all.filter((x) => tab.stages.includes(x.v.stage)).sort((a, b) => late(a) - late(b));
  const result = parseInquiryResult(sp.r);
  return (
    <div className="space-y-4 text-sm">
      <h1 className="text-xl font-bold">契約・引渡し・支払い（車買取）</h1>
      <p className="text-slate-600">お客様の専用画面と同じ内容を見て、段階・期限・書類・金額を更新します。期限切れ・期限が近い案件を上に出します。</p>
      {result && <p role="status" className={`rounded-lg p-3 ${result.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>{result.msg}</p>}
      <nav className="flex flex-wrap gap-2">
        {TABS.map((t) => <Link key={t.key} href={`/admin/deals?tab=${t.key}`} aria-current={t.key === tab.key ? 'page' : undefined} className={`inline-flex min-h-11 items-center rounded-lg border px-3 font-bold ${t.key === tab.key ? 'border-navy-500 bg-navy-500 text-white' : 'bg-white'}`}>{t.label}（{all.filter((x) => t.stages.includes(x.v.stage)).length}）</Link>)}
      </nav>
      {rows.length === 0 ? <p className="card p-8 text-center text-slate-500">この段階の案件はありません。</p> : (
        <ul className="space-y-2">
          {rows.map(({ l, v }) => (
            <li key={l.id}>
              <Link href={`/admin/deals/${l.id}`} className="card block p-4 hover:bg-slate-50">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-navy-700 px-2 py-0.5 text-xs font-bold text-white">{DEAL_STAGE_LABEL[v.stage]}</span>
                  <b>{l.name ?? '—'} 様</b><span className="text-slate-600">{v.car}</span><span className="ml-auto font-mono text-xs text-slate-500">{l.case_id}</span>
                </div>
                <p className="mt-1.5">{v.action.who === 'customer' ? 'お客様：' : v.action.who === 'buymo' ? 'BUYMO：' : ''}<b>{v.action.title}</b></p>
                {v.dues.map((d) => <p key={d.label} className={d.state === 'over' || d.state === 'today' ? 'font-bold text-red-700' : d.state === 'soon' ? 'font-bold text-amber-700' : 'text-slate-500'}>{d.label}：{d.text}（{d.note}）</p>)}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
