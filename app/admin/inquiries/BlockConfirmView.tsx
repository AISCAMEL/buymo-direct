import Link from 'next/link';
import { OPEN_STATUSES, STATUS_LABEL, type Lead } from '@/lib/leads/types';
import { BLOCK_KIND_LABEL, type BlockKind, type BlockedMark, type InquiryBlock } from '@/lib/leads/blocks';
import { PendingSubmitButton } from '@/components/admin/PendingSubmitButton';
import { blockInquiry } from './actions';
import { KIND, fmt } from './labels';

export type BlockChoiceView = { kind: BlockKind; value: string | null; disabled: string | null; already: InquiryBlock | null; others: Lead[]; openOthers: number };

/** ブロックの確認画面の表示（/admin/inquiries/[id]/block）。データの読み込みは page.tsx */
export function BlockConfirmView({ lead, content, result, mark, hit, blocksReady, choices }: {
  lead: Lead;
  content: { lines: string[]; entry: string | null; source: string | null };
  result: { ok: boolean; msg: string } | null;
  mark: BlockedMark | null;
  hit: InquiryBlock | null;
  blocksReady: boolean;
  choices: BlockChoiceView[];
}) {
  return (
    <div className="space-y-4 text-sm">
      <Link href={`/admin/inquiries/${lead.id}`} className="inline-flex min-h-11 items-center text-teal-700 underline">‹ 申込の詳細に戻る</Link>

      {result && <p role="status" data-part="inquiry-result" className={`rounded-lg border p-3 font-bold ${result.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`}>{result.msg}</p>}

      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-900">
        <h1 className="text-lg font-bold">この申込の相手をブロックしますか？</h1>
        <p className="mt-1">ブロックすると、選んだ対象（メールアドレス・ドメイン・電話番号）から届く申込・お問い合わせは「見送り（ブロック済み）」として記録だけされ、自動返信メール・社内メール・Slack・LINE・案件ボードには送られません。<b>お客様の通常の申込でないか、下の内容をよく確かめてください。</b>あとから「ブロック一覧」で解除できます。申込のデータは消えません。</p>
      </div>

      <section className="space-y-2 rounded-lg border bg-white p-4" aria-labelledby="target-h" data-part="block-target">
        <h2 id="target-h" className="font-bold">ブロックする申込</h2>
        <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
          <dt className="text-slate-500">受付番号</dt><dd className="font-mono">{lead.case_id ?? '—'}</dd>
          <dt className="text-slate-500">種類・状態</dt><dd>{KIND[lead.kind] ?? lead.kind}・{STATUS_LABEL[lead.status]}</dd>
          <dt className="text-slate-500">申込者名</dt><dd className="text-base font-bold">{lead.name ?? '—'} 様</dd>
          <dt className="text-slate-500">メール</dt><dd className="break-all font-bold">{lead.email_norm ?? '—'}</dd>
          <dt className="text-slate-500">電話</dt><dd className="font-bold">{lead.phone_norm ?? '—'}</dd>
          <dt className="text-slate-500">受付</dt><dd>{fmt(lead.created_at)}（受付{lead.entries}回）</dd>
          <dt className="text-slate-500">入口</dt><dd>{lead.refs.filter((r) => r.table !== 'board').map((r) => r.source).join(' → ') || '—'}</dd>
          {content.source && <><dt className="text-slate-500">流入元</dt><dd className="break-all">{content.source}</dd></>}
          <dt className="text-slate-500">内容</dt>
          <dd>
            {lead.summary && <p className="font-bold">{lead.summary}</p>}
            {content.lines.length > 0 && <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap break-words rounded bg-slate-50 p-2 font-sans text-xs text-slate-700">{content.lines.join('\n')}</pre>}
          </dd>
        </dl>
        {mark && <p className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-700">この申込にはすでにブロックの印があります（{BLOCK_KIND_LABEL[mark.kind]} {mark.value}・{fmt(mark.at)}）。</p>}
        {hit && <p className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-700">この申込の連絡先は、すでにブロック中です（{BLOCK_KIND_LABEL[hit.kind]} {hit.value}）。</p>}
      </section>

      {!blocksReady ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950">
          <p className="font-bold">ブロックの記録先（inquiry_blocks）がまだ作られていません</p>
          <p className="mt-1">データベースの設定（Supabase の SQL Editor で 20240813_inquiry_blocks.sql を実行）が済むと、ここから登録できます。設定が済むまでは、申込はふだんどおり受け付けます。</p>
        </div>
      ) : (
        <form action={blockInquiry} className="space-y-4 rounded-lg border bg-white p-4" data-part="block-form">
          <input type="hidden" name="id" value={lead.id} />
          <fieldset className="space-y-2">
            <legend className="mb-1 font-bold">ブロックする対象（1つ以上）</legend>
            {choices.map((c) => (
              <label key={c.kind} data-choice={c.kind} className={`block rounded-lg border p-3 ${c.disabled ? 'border-slate-200 bg-slate-50 text-slate-400' : 'cursor-pointer border-slate-300 hover:bg-slate-50'}`}>
                <span className="flex items-start gap-2">
                  <input type="checkbox" name="kind" value={c.kind} disabled={!!c.disabled} defaultChecked={c.kind === 'email' && !c.disabled} className="mt-1 h-4 w-4" />
                  <span className="min-w-0 flex-1">
                    <span className="font-bold">{BLOCK_KIND_LABEL[c.kind]}</span>
                    <span className="ml-2 break-all font-mono">{c.kind === 'domain' && c.value ? `@${c.value}` : (c.value ?? '—')}</span>
                    {c.already && <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-[11px] text-slate-700">登録済み</span>}
                    {c.disabled && <span className="block text-xs">{c.disabled}</span>}
                    {!c.disabled && c.kind === 'domain' && (
                      <span className="mt-1 block rounded bg-amber-50 px-2 py-1 text-xs font-bold text-amber-900" data-part="domain-warning">
                        影響範囲：@{c.value} と、その下の階層（例：mail.{c.value}）のメールアドレスから届く申込すべてが対象になります。同じ会社の別の人・別の部署も含まれます。
                      </span>
                    )}
                    {!c.disabled && (
                      <span className="mt-1 block text-xs text-slate-600" data-part="impact">
                        この対象に当たる、ほかの申込：<b>{c.others.length}件</b>{c.others.length > 0 && <>（うち対応中 {c.openOthers}件。登録してもこれらの状態は変わりません）</>}
                      </span>
                    )}
                    {c.others.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
                        {c.others.slice(0, 5).map((l) => (
                          <li key={l.id}><Link href={`/admin/inquiries/${l.id}`} className="text-teal-700 underline">{l.case_id}</Link> {l.name ?? '—'} 様・{c.kind === 'phone' ? l.phone_norm : l.email_norm}・{STATUS_LABEL[l.status]}</li>
                        ))}
                        {c.others.length > 5 && <li>ほか {c.others.length - 5}件</li>}
                      </ul>
                    )}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>

          <fieldset className="space-y-1">
            <legend className="mb-1 font-bold">この申込（{lead.case_id}）の扱い</legend>
            <label className="flex items-center gap-2"><input type="radio" name="status" value="lost" defaultChecked className="h-4 w-4" />「見送り」にする（対応中の一覧から外れる）</label>
            <label className="flex items-center gap-2"><input type="radio" name="status" value="closed" className="h-4 w-4" />「完了」にする（対応中の一覧から外れる）</label>
            <label className="flex items-center gap-2"><input type="radio" name="status" value="keep" className="h-4 w-4" />状態は変えない（いまの「{STATUS_LABEL[lead.status]}」のまま）</label>
            <p className="text-xs text-slate-500">どれを選んでも申込のデータは消えません。まだ送っていない連絡（再送待ち・後追い）は止めます。</p>
          </fieldset>

          <label className="block">
            <span className="mb-1 block font-bold">理由（社内メモ）</span>
            <input name="reason" defaultValue="業者の営業" maxLength={200} className="w-full rounded border px-3 py-2" />
          </label>

          <label className="flex items-start gap-2 rounded-lg bg-red-50 p-3 font-bold text-red-900">
            <input type="checkbox" name="confirm" value="1" required className="mt-0.5 h-4 w-4" />
            <span>上の申込者・連絡先・内容を確認しました。お客様の通常の申込ではありません。</span>
          </label>

          <div className="flex flex-wrap items-center gap-3">
            <PendingSubmitButton className="min-h-11 rounded-lg bg-red-600 px-4 py-2 font-bold text-white hover:bg-red-700" pendingText="登録しています…">ブロックを登録する</PendingSubmitButton>
            <Link href={`/admin/inquiries/${lead.id}`} className="min-h-11 rounded-lg border px-4 py-2.5 text-slate-700 hover:bg-slate-50">やめる</Link>
          </div>
        </form>
      )}
    </div>
  );
}
