import { requireAdmin } from '@/lib/admin';
import { SupabaseStore } from '@/lib/leads/store';
import { listAuditFailures } from '@/lib/leads/audit';
import Link from 'next/link';
import { OPEN_STATUSES, type Job, type Lead } from '@/lib/leads/types';
import { liveTransport } from '@/lib/leads/transport';
import { resendAuditFailure, resendInquiryJob } from './actions';
import { parseInquiryResult } from '@/lib/leads/admin-result';
import { LeadCard } from './LeadCard';
import { JOB, JOB_CLS, JOB_LABEL, fmt, jobNote } from './labels';
import { manualSetup } from '@/lib/leads/setup';
import { CopyTextButton } from '@/components/CopyTextButton';
import { SupabaseBlockStore } from '@/lib/leads/blocks';
import { DealerLeadsNotice } from '@/components/admin/DealerLeadsNotice';

export const dynamic = 'force-dynamic';

export default async function InquiriesPage({ searchParams }: { searchParams: Promise<{ all?: string; deleted?: string; r?: string; lead?: string }> }) {
  const { supabase } = await requireAdmin();
  const sp = await searchParams;
  const store = new SupabaseStore();
  const ready = await store.ready();
  const tx = liveTransport;
  const channels = [
    ['自動返信メール', !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)],
    ['社内メール', !!tx.opsEmail()],
    ['Slack #車買取', tx.slackConfigured()],
    ['案件ボード（GAS）', tx.gasConfigured()],
    ['公式LINE', !!process.env.LINE_MESSAGING_ACCESS_TOKEN],
  ] as const;
  const slackOn = tx.slackConfigured();
  // 操作の結果（actions.ts の ?r=ok:… / ng:…）。lead= の申込のカードにも出す
  const result = parseInquiryResult(sp.r);
  const setup = ready ? null : await manualSetup().catch(() => null);

  let leads: Lead[] = [];
  let jobs = new Map<string, Job[]>();
  let problems: Job[] = [];
  if (ready) {
    leads = sp.deleted ? await store.listDeletedLeads(200) : await store.listLeads(sp.all ? null : OPEN_STATUSES, 200);
    problems = await store.listJobs(['dead', 'failed'], 50);
    const all = await Promise.all(leads.map((l) => store.jobsForLead(l.id)));
    jobs = new Map(leads.map((l, i) => [l.id, all[i]]));
  }
  // ブロック（業者の営業など）：件数と、ブロック中の相手から届いた申込の件数（一覧へのリンクに出す）
  const blocks = new SupabaseBlockStore();
  const blocksReady = ready && (await blocks.ready());
  const activeBlocks = blocksReady ? (await blocks.active().catch(() => [])).length : 0;
  const blockedLeads = blocksReady ? (await store.listBlockedLeads(100).catch(() => [])).length : 0;
  const deletedCount = ready ? (sp.deleted ? leads.length : (await store.listDeletedLeads(200).catch(() => [])).length) : 0;
  const audit = ready ? [] : (await listAuditFailures(50).catch(() => [])).filter((f) => !f.resolved);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">申込の一元管理</h1>
        <p className="mt-1 text-sm text-slate-600">買取LP・正式査定・マイページ・廃車LP・お問い合わせの申込を、同じお客様ごとに1件にまとめています。状態を「成約・見送り・完了」にすると後追いが止まります。状態を変えずに後追いメールだけ止めることもできます。</p>
      </div>

      {result && (
        // スマホでは画面の下に固定して、どこまでスクロールしていても結果が見えるようにする
        <p role="status" data-part="inquiry-result" className={`fixed inset-x-3 bottom-3 z-50 rounded-lg border p-3 text-sm font-bold shadow-lg sm:static sm:font-normal sm:shadow-none ${result.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`}>
          {result.msg}
          {/* 成約・見送り・完了にすると対応中の一覧から外れるので、詳細への入口を残す */}
          {sp.lead && /^[0-9a-f-]{36}$/i.test(sp.lead) && !leads.some((l) => l.id === sp.lead) && <> <Link className="ml-1 underline" href={`/admin/inquiries/${sp.lead}`}>この申込を開く</Link></>}
        </p>
      )}

      {ready && (
        <p className="text-sm" data-part="blocks-link">
          <Link href="/admin/inquiries/blocks" className="font-bold text-teal-700 underline">ブロック一覧{blocksReady ? `（ブロック中 ${activeBlocks}件・ブロック済みの申込 ${blockedLeads}件）` : '（準備が必要です）'}</Link>
          <span className="ml-2 text-xs text-slate-500">業者の営業などは、各申込の「ブロックする」から登録できます。ブロック中の相手からの申込は対応中の一覧に出ません。</span>
          <Link href="/admin/inquiries?deleted=1" className="ml-3 font-bold text-red-700 underline" data-part="deleted-link">削除済み（{deletedCount}件）</Link>
          <span className="ml-2 text-xs text-slate-500">「削除する」で消した申込はここから戻せます。</span>
        </p>
      )}

      <DealerLeadsNotice supabase={supabase} />

      <section className="flex flex-wrap gap-2 text-xs" aria-label="通知の接続状況">
        {channels.map(([label, on]) => (
          <span key={label} className={`rounded-full px-3 py-1 ${on ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{label}：{on ? '接続済み' : '未設定'}</span>
        ))}
      </section>

      {!slackOn && (
        <details className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
          <summary className="cursor-pointer font-bold text-slate-700">Slack は未設定です（申込の受付は止まりません）</summary>
          <div className="mt-2 space-y-1 text-slate-600">
            <p>申込はこれまでどおり、メール・公式LINE・案件ボードに届きます。Slack の #車買取 にも流したいときだけ、次の設定をしてください（約5分）。</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Slack で「Incoming Webhook（着信Webhook）」を追加し、投稿先に <b>#車買取</b> を選ぶ。表示された URL をコピーする。</li>
              <li><a className="text-teal-700 underline" href="https://vercel.com/ais-projects-32d56b50/buymo-direct/settings/environment-variables" target="_blank" rel="noreferrer">Vercel の環境変数の画面</a>で、名前 <code className="rounded bg-slate-100 px-1">SLACK_KAITORI_WEBHOOK_URL</code>・値にコピーした URL・環境は Production を選んで保存する。</li>
              <li>Vercel の Deployments で最新の本番を「Redeploy」する。この表示が「接続済み」になれば完了です。</li>
            </ol>
            <p className="text-xs text-slate-500">URL は秘密の情報です。チャットやメールに貼らず、Vercel の画面に直接入力してください。</p>
          </div>
        </details>
      )}

      {!ready && (
        <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-bold">申込の記録先がまだ作られていません</p>
          <p>申込の受付と、メール・LINE・案件ボードへの連絡はふだんどおり動いています。ただし次の3つはまだ使えません：同じ方の申込を1件にまとめる・後追いメール・対応状況の管理（この下の一覧）。</p>
          {setup ? (
            <div className="space-y-2 rounded-md border border-amber-200 bg-white p-3">
              <p className="font-bold">1回だけの設定（約3分）</p>
              <ol className="list-decimal space-y-1 pl-5">
                <li>下の「設定用の文をコピー」を押す。</li>
                <li>{setup.editorUrl ? <a className="font-bold text-teal-700 underline" href={setup.editorUrl} target="_blank" rel="noreferrer">Supabase の入力画面を開く</a> : 'Supabase の「SQL Editor」を開く'}（ログインが必要です）→ 貼り付けて、右下の <b>Run</b> を押す。「Success」と出れば完了です。</li>
                <li>このページを読み込み直す。この黄色い表示が消えれば使えます。</li>
              </ol>
              <CopyTextButton text={setup.sql} label="設定用の文をコピー" />
              <p className="text-xs text-slate-500">表を足すだけの文です。今あるデータは消えたり変わったりしません。何度実行しても大丈夫です（対象：{setup.files.join('・')}）。</p>
            </div>
          ) : (
            <p>設定の手順は <a className="text-teal-700 underline" href="/admin/migrations">データベースの更新</a> の画面を見てください。</p>
          )}
          <p className="text-xs text-amber-800">この画面の設定のほか、Vercel に <code>SUPABASE_DB_URL</code> を登録して再デプロイする方法でも作れます（以後の更新も自動になります）。</p>
        </div>
      )}

      {!ready && (
        <section>
          <h2 className="mb-2 font-bold">送信に失敗したもの（{audit.length}件）</h2>
          {audit.length === 0 ? <p className="text-sm text-slate-500">ありません。</p> : (
            <ul className="divide-y rounded-lg border bg-white text-sm">
              {audit.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center gap-3 p-3">
                  <span className="text-slate-500">{fmt(f.created_at)}</span>
                  <span className="font-bold">{JOB[f.kind] ?? f.kind}</span>
                  <span>{f.caseId ?? '—'} {f.name ?? ''}</span>
                  <span className="text-xs text-red-700">{jobNote({ kind: f.kind, last_error: f.error })}</span>
                  <span className="text-xs text-slate-500">{f.attempts}回</span>
                  <form action={resendAuditFailure}><input type="hidden" name="id" value={f.id} /><button className="rounded border px-2 py-1 text-xs hover:bg-slate-50">再送</button></form>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {ready && problems.length > 0 && (
        <section>
          <h2 className="mb-2 font-bold text-red-700">送信できていないもの（{problems.length}件）</h2>
          <ul className="divide-y rounded-lg border border-red-200 bg-white text-sm">
            {problems.map((j) => {
              const l = leads.find((x) => x.id === j.lead_id);
              return (
                <li key={j.id} className="flex flex-wrap items-center gap-3 p-3">
                  <span className={`rounded px-2 py-0.5 text-xs ${JOB_CLS[j.status]}`}>{JOB_LABEL[j.status]}</span>
                  <span className="font-bold">{JOB[j.kind] ?? j.kind}</span>
                  <span>{l ? `${l.case_id ?? ''} ${l.name ?? ''}` : ''}</span>
                  <span className="text-xs text-red-700">{jobNote(j)}</span>
                  <span className="text-xs text-slate-500">{j.attempts}回・次回 {fmt(j.next_attempt_at)}</span>
                  <form action={resendInquiryJob}><input type="hidden" name="id" value={j.id} /><button className="rounded border px-2 py-1 text-xs hover:bg-slate-50">今すぐ再送</button></form>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {ready && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold">{sp.deleted ? '削除済みの申込' : sp.all ? 'すべての申込' : '対応中の申込'}（{leads.length}件）</h2>
            <span className="flex gap-3 text-xs">
              {sp.deleted
                ? <a href="/admin/inquiries" className="text-teal-700 underline">対応中だけ</a>
                : <a href={sp.all ? '/admin/inquiries' : '/admin/inquiries?all=1'} className="text-teal-700 underline">{sp.all ? '対応中だけ' : '完了も含めて見る'}</a>}
              {!sp.deleted && <a href="/admin/inquiries?deleted=1" className="text-red-700 underline">削除済みを見る</a>}
            </span>
          </div>
          {leads.length === 0 && <p className="text-sm text-slate-500">表示する申込はありません。</p>}
          <ul className="space-y-3">
            {leads.map((l) => <LeadCard key={l.id} lead={l} jobs={jobs.get(l.id) ?? []} just={result && sp.lead === l.id ? result : null} />)}
          </ul>
        </section>
      )}
    </div>
  );
}
