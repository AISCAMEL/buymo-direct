import Link from 'next/link';
import { requireAdmin } from '@/lib/admin';
import { SupabaseStore } from '@/lib/leads/store';
import { STATUS_LABEL, type Lead } from '@/lib/leads/types';
import { BLOCK_KIND_LABEL, SupabaseBlockStore, blockedMark, type InquiryBlock } from '@/lib/leads/blocks';
import { parseInquiryResult } from '@/lib/leads/admin-result';
import { PendingSubmitButton } from '@/components/admin/PendingSubmitButton';
import { releaseInquiryBlock } from '../actions';
import { KIND, fmt } from '../labels';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'ブロック一覧', robots: { index: false, follow: false } };

const shown = (b: Pick<InquiryBlock, 'kind' | 'value'>) => (b.kind === 'domain' ? `@${b.value}` : b.value);

/** 申込のブロック一覧：有効なブロック（解除できる）・ブロック済みの申込・解除の履歴 */
export default async function InquiryBlocksPage({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const result = parseInquiryResult(sp.r);
  const blocks = new SupabaseBlockStore();
  const ready = await blocks.ready();
  const all: InquiryBlock[] = ready ? await blocks.list(300).catch(() => []) : [];
  const active = all.filter((b) => !b.released_at);
  const released = all.filter((b) => b.released_at).slice(0, 30);
  const store = new SupabaseStore();
  const leads: Lead[] = ready && (await store.ready()) ? await store.listBlockedLeads(100).catch(() => []) : [];
  const arrivals = leads.filter((l) => blockedMark(l)?.via === 'arrival');
  const sources = leads.filter((l) => blockedMark(l)?.via !== 'arrival');

  return (
    <div className="space-y-6 text-sm">
      <Link href="/admin/inquiries" className="inline-flex min-h-11 items-center text-teal-700 underline">‹ 申込の一覧に戻る</Link>
      <div>
        <h1 className="text-xl font-bold">ブロック一覧</h1>
        <p className="mt-1 text-slate-600">ブロック中の相手（メールアドレス・ドメイン・電話番号）から届く申込・お問い合わせは、「見送り（ブロック済み）」として記録だけされ、自動返信メール・社内メール・Slack・LINE・案件ボードには送られません。申込フォーム・お問い合わせ・廃車・マイページ・加盟店申込・ローン申込のすべての入口が対象です。登録は申込のカードの「ブロックする」から行います。</p>
      </div>

      {result && (
        <p role="status" data-part="inquiry-result" className={`fixed inset-x-3 bottom-3 z-50 rounded-lg border p-3 font-bold shadow-lg sm:static sm:font-normal sm:shadow-none ${result.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`}>{result.msg}</p>
      )}

      {!ready && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950">
          <p className="font-bold">ブロックの記録先（inquiry_blocks）がまだ作られていません</p>
          <p className="mt-1">Supabase の SQL Editor で 20240813_inquiry_blocks.sql を実行すると使えます。それまでは、申込はふだんどおり受け付けます（ブロックはされません）。</p>
        </div>
      )}

      {ready && (
        <section aria-labelledby="active-h">
          <h2 id="active-h" className="mb-2 font-bold">ブロック中（{active.length}件）</h2>
          {active.length === 0 ? <p className="text-slate-500">ありません。</p> : (
            <ul className="divide-y rounded-lg border bg-white" data-part="active-blocks">
              {active.map((b) => (
                <li key={b.id} data-block={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3">
                  <span className="rounded bg-red-50 px-2 py-0.5 text-xs font-bold text-red-700">{BLOCK_KIND_LABEL[b.kind]}</span>
                  <span className="break-all font-mono font-bold">{shown(b)}</span>
                  {b.reason && <span className="text-slate-600">{b.reason}</span>}
                  <span className="text-xs text-slate-500">{fmt(b.created_at)} 登録{b.source_case_id && <>（{b.source_lead_id ? <Link className="text-teal-700 underline" href={`/admin/inquiries/${b.source_lead_id}`}>{b.source_case_id}</Link> : b.source_case_id} から）</>}</span>
                  <form action={releaseInquiryBlock} className="ml-auto">
                    <input type="hidden" name="id" value={b.id} />
                    <input type="hidden" name="label" value={`${BLOCK_KIND_LABEL[b.kind]} ${shown(b)}`} />
                    <PendingSubmitButton className="min-h-9 rounded border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50" pendingText="解除しています…">解除する</PendingSubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-1 text-xs text-slate-500">解除すると、これから届く申込はふだんどおり受け付けます。すでに「見送り」にした申込の状態は変わりません（必要なら申込の詳細から変えてください）。</p>
        </section>
      )}

      {ready && (
        <section aria-labelledby="arrivals-h">
          <h2 id="arrivals-h" className="mb-2 font-bold">ブロック中の相手から届いた申込（{arrivals.length}件）</h2>
          {arrivals.length === 0 ? <p className="text-slate-500">ありません。</p> : <LeadList leads={arrivals} />}
        </section>
      )}

      {ready && sources.length > 0 && (
        <section aria-labelledby="sources-h">
          <h2 id="sources-h" className="mb-2 font-bold">ブロックを登録した申込（{sources.length}件）</h2>
          <LeadList leads={sources} />
        </section>
      )}

      {ready && released.length > 0 && (
        <section aria-labelledby="released-h">
          <h2 id="released-h" className="mb-2 font-bold text-slate-600">解除したブロック（直近{released.length}件）</h2>
          <ul className="divide-y rounded-lg border bg-white text-slate-500">
            {released.map((b) => (
              <li key={b.id} className="flex flex-wrap gap-x-3 p-3">
                <span>{BLOCK_KIND_LABEL[b.kind]}</span><span className="break-all font-mono">{shown(b)}</span>
                <span className="text-xs">{fmt(b.created_at)} 登録 → {fmt(b.released_at!)} 解除</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function LeadList({ leads }: { leads: Lead[] }) {
  return (
    <ul className="divide-y rounded-lg border bg-white" data-part="blocked-leads">
      {leads.map((l) => {
        const m = blockedMark(l)!;
        return (
          <li key={l.id} className="p-3">
            <Link href={`/admin/inquiries/${l.id}`} className="flex flex-wrap items-center gap-2 hover:underline">
              <span className="font-mono text-xs text-slate-500">{l.case_id}</span>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-xs">{KIND[l.kind] ?? l.kind}</span>
              <span className="font-bold text-teal-800">{l.name ?? '—'} 様</span>
              <span className="text-slate-600">{l.summary}</span>
              <span className="ml-auto rounded bg-slate-100 px-2 py-0.5 text-xs">{STATUS_LABEL[l.status]}</span>
            </Link>
            <p className="mt-1 text-xs text-slate-500">{fmt(l.created_at)} 受付・メール {l.email_norm ?? '—'}・電話 {l.phone_norm ?? '—'}・該当：{BLOCK_KIND_LABEL[m.kind]} {m.kind === 'domain' ? `@${m.value}` : m.value}</p>
          </li>
        );
      })}
    </ul>
  );
}
