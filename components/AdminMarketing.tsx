'use client';
import { useState } from 'react';
import { PREPARED_COLUMNS } from '@/lib/marketing/prepared-columns';
import { useRouter } from 'next/navigation';
import type { Channel, Draft } from '@/lib/marketing/drafts';

const STATUS: Record<string, string> = { draft: '下書き', approved: '承認済み', published: '公開・投稿済み', rejected: '見送り', failed: '失敗' };
const MAIN: Record<Channel, { key: string; label: string; rows: number }[]> = {
  kaitori_column: [{ key: 'title', label: 'タイトル', rows: 1 }, { key: 'meta', label: '説明文', rows: 2 }, { key: 'html', label: '本文（HTML）', rows: 14 }],
  instagram: [{ key: 'caption', label: 'キャプション', rows: 6 }, { key: 'imageUrl', label: '画像URL（公開URL・JPEG）', rows: 1 }],
  gbp_post: [{ key: 'summary', label: '投稿文', rows: 6 }, { key: 'ctaUrl', label: 'ボタンのリンク先', rows: 1 }, { key: 'imageUrl', label: '写真URL（任意）', rows: 1 }],
  gbp_qa: [{ key: 'question', label: '質問', rows: 2 }, { key: 'answer', label: '回答', rows: 4 }],
  review_reply: [{ key: 'reply', label: '返信文', rows: 6 }],
};

async function call(body: Record<string, unknown>) {
  const r = await fetch('/api/admin/marketing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || `エラー ${r.status}`);
  return j as { message?: string; status?: string; url?: string; created?: string[]; connected?: boolean };
}

function DraftCard({ d, labels, onDone }: { d: Draft; labels: Record<string, string>; onDone: (m: string) => void }) {
  const [p, setP] = useState<Record<string, unknown>>(d.payload);
  const [at, setAt] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (body: Record<string, unknown>, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    setBusy(true);
    try { const r = await call(body); onDone(r.message ?? '完了しました'); } catch (e) { onDone(e instanceof Error ? e.message : '失敗しました'); } finally { setBusy(false); }
  };
  const fields = MAIN[d.channel];
  const copyText = d.channel === 'instagram' ? `${String(p.caption ?? '')}\n\n${((p.hashtags as string[]) ?? []).map((h) => `#${h}`).join(' ')}` : d.channel === 'gbp_qa' ? `Q. ${p.question}\nA. ${p.answer}` : String(p.reply ?? p.summary ?? '');
  const manual = (d.result as { manual?: boolean } | null)?.manual;
  return (
    <div className="card space-y-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span><b className="text-navy-800">{labels[d.channel]}</b>　{new Date(d.created_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}</span>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-bold">{STATUS[d.status]}{d.scheduled_at ? `（予定 ${new Date(d.scheduled_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}）` : ''}</span>
      </div>
      {d.channel === 'review_reply' && <p className="rounded-lg bg-slate-50 p-2 text-sm">口コミ（★{String(p.rating ?? '?')} {String(p.reviewer ?? '')}）：{String(p.reviewText ?? '')}</p>}
      {fields.map((f) => (
        <label key={f.key} className="block text-xs font-bold text-slate-600">{f.label}
          {f.rows === 1
            ? <input className="input mt-1 w-full" value={String(p[f.key] ?? '')} onChange={(e) => setP({ ...p, [f.key]: e.target.value })} disabled={d.status === 'published'} />
            : <textarea className="input mt-1 w-full font-normal" rows={f.rows} value={String(p[f.key] ?? '')} onChange={(e) => setP({ ...p, [f.key]: e.target.value })} disabled={d.status === 'published'} />}
        </label>
      ))}
      {d.channel === 'instagram' && <p className="text-xs text-slate-500">ハッシュタグ：{((p.hashtags as string[]) ?? []).map((h) => `#${h}`).join(' ')}</p>}
      {d.result && (d.result as { error?: string }).error && <p className="text-xs text-red-700">{String((d.result as { error?: string }).error)}</p>}
      {manual && <p className="text-xs text-amber-700">投稿先が未接続のため、手動投稿を待っています。文面をコピーして投稿したら「手動で投稿済み」を押してください。</p>}
      <div className="flex flex-wrap items-center gap-2">
        {(d.status === 'draft' || d.status === 'failed') && <>
          <button className="btn btn-outline text-xs" disabled={busy} onClick={() => run({ action: 'save', id: d.id, payload: p })}>保存</button>
          <input type="datetime-local" className="input text-xs" value={at} onChange={(e) => setAt(e.target.value)} title="空欄ならすぐ公開・投稿" />
          <button className="btn btn-primary text-xs" disabled={busy} onClick={() => run({ action: 'approve', id: d.id, payload: p, scheduledAt: at ? new Date(at).toISOString() : null }, at ? '指定した日時に公開・投稿します。承認しますか？' : '承認すると、すぐに公開・投稿します。よろしいですか？')}>承認{at ? '（予約）' : 'して公開'}</button>
          <button className="btn btn-outline opacity-70 text-xs" disabled={busy} onClick={() => run({ action: 'reject', id: d.id })}>見送り</button>
        </>}
        {d.status === 'approved' && <>
          {!manual && <button className="btn btn-primary text-xs" disabled={busy} onClick={() => run({ action: 'publish_now', id: d.id }, '今すぐ公開・投稿しますか？')}>今すぐ公開・投稿</button>}
          <button className="btn btn-outline text-xs" onClick={() => { navigator.clipboard.writeText(copyText); onDone('文面をコピーしました'); }}>文面をコピー</button>
          <button className="btn btn-outline text-xs" disabled={busy} onClick={() => run({ action: 'manual_done', id: d.id })}>手動で投稿済み</button>
          <button className="btn btn-outline opacity-70 text-xs" disabled={busy} onClick={() => run({ action: 'reopen', id: d.id })}>下書きに戻す</button>
        </>}
        {d.status === 'published' && d.channel === 'kaitori_column' && <a className="text-xs underline" href={`https://kaitori.buymo.me/column/${String(p.slug)}`} target="_blank" rel="noreferrer">公開ページを開く</a>}
        {d.status === 'rejected' && <button className="btn btn-outline opacity-70 text-xs" disabled={busy} onClick={() => run({ action: 'reopen', id: d.id })}>下書きに戻す</button>}
      </div>
    </div>
  );
}

export function AdminMarketing({ drafts, labels, ready }: { drafts: Draft[]; labels: Record<string, string>; ready: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'todo' | 'approved' | 'done'>('todo');
  const [deal, setDeal] = useState({ car: '', year: '', mileage: '', price: '', note: '', imageUrl: '' });
  const [review, setReview] = useState({ reviewer: '', rating: '5', text: '' });
  const done = (m: string) => { setMsg(m); router.refresh(); };
  const gen = async (body: Record<string, unknown>) => {
    setBusy(true); setMsg('作成しています…（1〜2分かかることがあります）');
    try { const r = await call(body); done(r.created ? `作成：${r.created.length} 件${r.connected === false ? '（GBP 未接続のため口コミは取得できません）' : ''}` : '下書きを作りました'); } catch (e) { setMsg(e instanceof Error ? e.message : '失敗しました'); } finally { setBusy(false); }
  };
  const shown = drafts.filter((d) => (tab === 'todo' ? ['draft', 'failed'].includes(d.status) : tab === 'approved' ? d.status === 'approved' : ['published', 'rejected'].includes(d.status)));
  return (
    <div className="space-y-4">
      <div className="card space-y-3 p-4">
        <h2 className="text-sm font-black text-navy-800">下書きを今すぐ作る</h2>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-outline text-xs" disabled={busy || !ready} onClick={() => gen({ action: 'generate', channel: 'kaitori_column' })}>買取コラム</button>
          <button className="btn btn-outline text-xs" disabled={busy || !ready} onClick={() => gen({ action: 'generate', channel: 'gbp_post' })}>GBP 投稿</button>
          <button className="btn btn-outline text-xs" disabled={busy || !ready} onClick={() => gen({ action: 'generate', channel: 'gbp_qa' })}>GBP Q&A（3件）</button>
          <button className="btn btn-outline text-xs" disabled={busy || !ready} onClick={() => gen({ action: 'fetch_reviews' })}>GBP の口コミを取得して返信案</button>
        </div>
        <div className="space-y-1" data-prepared-columns>
          <p className="text-xs font-bold text-slate-600">用意済みの記事を下書きに登録（AI は使いません。登録後、内容を確認して「承認して公開」）</p>
          <div className="flex flex-wrap gap-2">
            {PREPARED_COLUMNS.map((c) => (
              <button key={c.key} className="btn btn-outline text-xs" disabled={busy || !ready} onClick={async () => {
                setBusy(true);
                try { await call({ action: 'import_prepared', opts: { key: c.key } }); done(`「${c.payload.title}」を下書きに登録しました`); } catch (e) { setMsg(e instanceof Error ? e.message : '失敗しました'); } finally { setBusy(false); }
              }}>{c.label}</button>
            ))}
          </div>
        </div>
        <details className="text-sm"><summary className="cursor-pointer font-bold">実際の買取実績から Instagram 投稿を作る</summary>
          <p className="mt-1 text-xs text-slate-500">入力した事実だけを使います（数字や感想は足しません）。お客様の個人情報は入れないでください。</p>
          <div className="mt-2 grid gap-2 md:grid-cols-3">
            {(['car', 'year', 'mileage', 'price', 'note', 'imageUrl'] as const).map((k) => (
              <input key={k} className="input text-sm" placeholder={{ car: '車種（必須）例：トヨタ プリウス', year: '年式 例：2018年', mileage: '走行 例：8万km', price: '買取額 例：65万円', note: 'メモ 例：事故歴あり', imageUrl: '画像URL（公開URL）' }[k]} value={deal[k]} onChange={(e) => setDeal({ ...deal, [k]: e.target.value })} />
            ))}
          </div>
          <button className="btn btn-outline mt-2 text-xs" disabled={busy || !ready || !deal.car} onClick={() => gen({ action: 'add_deal', opts: deal })}>下書きを作る</button>
        </details>
        <details className="text-sm"><summary className="cursor-pointer font-bold">口コミを貼り付けて返信案を作る（GBP 未接続のとき）</summary>
          <div className="mt-2 grid gap-2 md:grid-cols-4">
            <input className="input text-sm" placeholder="投稿者名" value={review.reviewer} onChange={(e) => setReview({ ...review, reviewer: e.target.value })} />
            <select className="input text-sm" value={review.rating} onChange={(e) => setReview({ ...review, rating: e.target.value })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>★{n}</option>)}</select>
          </div>
          <textarea className="input mt-2 w-full text-sm" rows={3} placeholder="口コミの本文" value={review.text} onChange={(e) => setReview({ ...review, text: e.target.value })} />
          <button className="btn btn-outline mt-2 text-xs" disabled={busy || !ready || !review.text} onClick={() => gen({ action: 'add_review', opts: review })}>返信案を作る</button>
        </details>
        {msg && <p className="rounded-lg bg-slate-50 p-2 text-sm">{msg}</p>}
      </div>
      <div className="flex gap-2 text-sm">
        {([['todo', '承認待ち'], ['approved', '承認済み（予約・手動待ち）'], ['done', '公開済み・見送り']] as const).map(([k, l]) => (
          <button key={k} className={`rounded-full px-3 py-1 font-bold ${tab === k ? 'bg-navy-800 text-white' : 'bg-slate-100'}`} onClick={() => setTab(k)}>{l}（{drafts.filter((d) => (k === 'todo' ? ['draft', 'failed'].includes(d.status) : k === 'approved' ? d.status === 'approved' : ['published', 'rejected'].includes(d.status))).length}）</button>
        ))}
      </div>
      {shown.length === 0 ? <p className="text-sm text-slate-500">ありません。</p> : shown.map((d) => <DraftCard key={d.id} d={d} labels={labels} onDone={done} />)}
    </div>
  );
}
