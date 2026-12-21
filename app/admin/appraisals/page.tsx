import Link from 'next/link';
import { BulkDeleteBar, BulkPick } from '@/components/BulkDelete';
import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { ClipboardCheck, Inbox, Phone, Mail, User } from 'lucide-react';
import { formatYen } from '@/lib/format';
import { diagnosisLabel, sellTimingLabel } from '@/lib/appraisal-diagnosis';
import { sendAppraisalToBuyback, reassessAppraisal, markAppraisalInReview, quoteAppraisal } from './actions';
import { initialLadder, suggestedLadder, quoteDefaults, hqQuote, type AppraisalPricingRow } from '@/lib/hq-pricing';
import { CONDITION_LABEL } from '@/lib/appraisal-input';
import type { PriceLadder } from '@/lib/price-ladder';

export const dynamic = 'force-dynamic';

type Row = {
  id: string;
  maker: string;
  model: string;
  year: number;
  mileage_km: number;
  prefecture: string;
  condition: string;
  notes: string | null;
  status: string;
  price_low: number | null;
  price_high: number | null;
  ai_price_low: number | null;
  ai_price_high: number | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  user_id: string | null;
  source: string | null;
  created_at: string;
  // 詳細情報
  grade: string | null;
  type_code: string | null;
  vin: string | null;
  transmission: string | null;
  fuel: string | null;
  body_type: string | null;
  color: string | null;
  shaken_until: string | null;
  repair_detail: string | null;
  equipment: string | null;
  one_owner: boolean | null;
  has_records: boolean | null;
  non_smoking: boolean | null;
  photos: { url: string; caption: string | null }[] | null;
  diagnosis: Record<string, string> | null;
  sell_timing: string | null;
  listing_id: string | null;
  converted_at: string | null;
} & AppraisalPricingRow & { quoted_at?: string | null; customer_choice?: string | null; chosen_at?: string | null };

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: '受付中', cls: 'bg-gold-100 text-gold-600' },
  in_review: { label: '査定中', cls: 'bg-navy-50 text-navy-700' },
  completed: { label: '査定完了', cls: 'bg-emerald-50 text-emerald-700' },
  won: { label: '成約', cls: 'bg-emerald-100 text-emerald-700' },
  lost: { label: '見送り', cls: 'bg-slate-100 text-slate-500' },
  closed: { label: '完了', cls: 'bg-slate-100 text-slate-600' },
};
function LadderCol({ title, l, note }: { title: string; l: PriceLadder | null; note?: string }) {
  return (
    <div className="rounded-lg bg-white p-3">
      <p className="text-xs font-black text-slate-500">{title}</p>
      {l ? (
        <dl className="mt-1 space-y-0.5 text-xs tabular-nums">
          <div className="flex justify-between"><dt className="text-slate-500">市場相場</dt><dd>{formatYen(l.market)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">ダイレクト</dt><dd className="font-black text-gold-600">{formatYen(l.direct)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">すぐ買取</dt><dd className="font-bold">{formatYen(l.aiLower)}〜{formatYen(l.aiUpper)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">買取保証</dt><dd>{formatYen(l.guarantee)}</dd></div>
        </dl>
      ) : <p className="mt-1 text-xs text-slate-400">—</p>}
      {note && <p className="mt-1 text-[11px] leading-snug text-slate-400">{note}</p>}
    </div>
  );
}

/** 本部プライシング：初回AI → AI再査定（詳しい情報）→ 本部の提示。 */
function HqPricingPanel({ r }: { r: Row }) {
  const first = initialLadder(r);
  const again = suggestedLadder(r);
  const quoted = hqQuote(r);
  const d = quoteDefaults(r);
  const s = r.hq_suggested as (Row['hq_suggested'] & { confidence?: string; comment?: string | null }) | null | undefined;
  return (
    <div className="mt-3 rounded-xl border border-navy-100 bg-navy-50/60 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-black text-navy-800">本部プライシング</p>
        {quoted && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">提示済み{r.quoted_at ? `（${new Date(r.quoted_at).toLocaleString('ja-JP')}）` : ''}</span>}
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <LadderCol title="① 初回のAI査定" l={first} note="お客さまが最初に見た金額" />
        <LadderCol title="② AI再査定（詳しい情報）" l={again} note={s ? `${s.source === 'ai' ? 'AI' : '計算式'}・信頼度 ${s.confidence ?? '-'}${s.comment ? `：${s.comment}` : ''}` : 'グレード・色・車検・修復歴・地域で再計算'} />
        <div className="rounded-lg bg-white p-3">
          <p className="text-xs font-black text-slate-500">③ 本部の提示</p>
          {quoted ? (
            <dl className="mt-1 space-y-0.5 text-xs tabular-nums">
              <div className="flex justify-between"><dt className="text-slate-500">市場相場</dt><dd>{formatYen(quoted.market)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">ダイレクト</dt><dd className="font-black text-gold-600">{formatYen(quoted.direct)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">すぐ買取</dt><dd className="font-bold">{formatYen(quoted.buyLower)}〜{formatYen(quoted.buyUpper)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">買取保証</dt><dd>{quoted.guarantee ? formatYen(quoted.guarantee) : '—'}</dd></div>
            </dl>
          ) : <p className="mt-1 text-xs text-slate-400">まだ提示していません</p>}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-2">
        <form action={reassessAppraisal}>
          <input type="hidden" name="id" value={r.id} />
          <button type="submit" className="rounded-lg border border-navy-200 bg-white px-3 py-1.5 text-xs font-bold text-navy-700 hover:bg-navy-50">② AI再査定する</button>
        </form>
        <a href={`/admin/seller-journeys/${r.id}`} className="rounded-lg border border-gold-200 bg-gold-50 px-3 py-1.5 text-xs font-bold text-gold-700 hover:bg-gold-100">3つの金額で提示（チャレンジ提案）→</a>
        {r.status === 'pending' && (
          <form action={markAppraisalInReview}>
            <input type="hidden" name="id" value={r.id} />
            <button type="submit" className="rounded-lg border border-navy-200 bg-white px-3 py-1.5 text-xs font-bold text-navy-700 hover:bg-navy-50">「本部で査定中」をお知らせ</button>
          </form>
        )}
      </div>

      <form action={quoteAppraisal} className="mt-3 grid gap-2 border-t border-navy-100 pt-3 sm:grid-cols-5">
        <input type="hidden" name="id" value={r.id} />
        {([
          ['hq_market', '市場相場（参考）', d?.market],
          ['hq_direct', 'ダイレクト推奨価格 *', d?.direct],
          ['price_low', 'すぐ買取（下限）*', d?.low],
          ['price_high', 'すぐ買取（上限）*', d?.high],
          ['hq_guarantee', '買取保証', d?.guarantee],
        ] as const).map(([name, label, v]) => (
          <label key={name} className="block">
            <span className="block text-xs font-bold text-slate-500">{label}</span>
            <input name={name} type="number" min={0} step={1000} defaultValue={v ?? undefined} required={label.endsWith('*')} className="input h-9 w-full text-sm" />
          </label>
        ))}
        <label className="block sm:col-span-5">
          <span className="block text-xs font-bold text-slate-500">お客さまへのコメント（任意）</span>
          <textarea name="hq_comment" rows={2} defaultValue={r.hq_comment ?? ''} placeholder="例：記録簿あり・ワンオーナーのため、AI査定より上げてご提示します。" className="input w-full text-sm" />
        </label>
        <div className="flex flex-wrap items-center gap-2 sm:col-span-5">
          <button type="submit" className="btn-accent h-9 px-4 text-sm">{quoted ? '提示し直す' : 'この内容でお客さまに提示する'}</button>
          <span className="text-xs text-slate-400">初期値は ②（なければ①）。提示すると「査定完了」になり、LINE・マイページのお知らせ・メールで届きます。</span>
        </div>
      </form>
    </div>
  );
}

const COND = CONDITION_LABEL;

export default async function AdminAppraisalsPage() {
  await requireAdmin();

  let rows: Row[] = [];
  let tableMissing = false;
  try {
    const service = createServiceClient();
    const { data, error } = await service
      .from('appraisal_requests')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) tableMissing = true;
    rows = (data ?? []) as Row[];
  } catch {
    tableMissing = true;
  }

  const pending = rows.filter((r) => r.status === 'pending' || r.status === 'in_review').length;

  // 買取審査へ送信済みの査定（連携用マイグレーション未適用時は空扱い）
  const sentToBuyback = new Set<string>();
  try {
    const svc = createServiceClient();
    const { data: sentRows, error: sentError } = await svc
      .from('buyback_requests')
      .select('appraisal_id')
      .not('appraisal_id', 'is', null)
      .limit(500);
    if (!sentError) {
      for (const x of (sentRows ?? []) as { appraisal_id: string }[]) sentToBuyback.add(x.appraisal_id);
    }
  } catch { /* 未適用時は無視 */ }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <ClipboardCheck className="h-6 w-6 text-navy-500" />
        <h1 className="text-2xl font-black">査定依頼</h1>
        {pending > 0 && <span className="rounded-full bg-gold-100 px-2.5 py-0.5 text-xs font-black text-gold-600">未処理 {pending} 件</span>}
      </div>

      {tableMissing && (
        <div className="card border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
          <p className="font-bold">appraisal_requests テーブル（拡張）が見つからないか未適用です。</p>
          <p className="mt-1">Supabase SQL エディタで <code>supabase/migrations/20240723_appraisal_formal.sql</code> を実行してください。</p>
        </div>
      )}

      {rows.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 p-12 text-center text-slate-400">
          <Inbox className="h-8 w-8" />
          <p className="text-sm">査定依頼はまだありません。</p>
        </div>
      ) : (
        <div className="space-y-4">
          <BulkDeleteBar tableKey="appraisals" total={rows.length} />
          {rows.map((r) => {
            const s = STATUS[r.status] ?? STATUS.pending;
            const hasPrice = (r.price_low != null && r.price_high != null && r.price_low > 0) || (r.ai_price_low != null && r.ai_price_high != null && r.ai_price_low > 0);
            return (
              <div key={r.id} className="card p-5">
                <BulkPick id={r.id} />
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${s.cls}`}>{s.label}</span>
                  {r.customer_choice === 'buyback' && (
                    <span className="rounded-full bg-gold-500 px-2 py-0.5 text-xs font-black text-[#2E2408]">
                      お客様が「すぐ買取」を申し込み{r.chosen_at ? `（${new Date(r.chosen_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}）` : ''}
                    </span>
                  )}
                  <span className="font-black text-slate-800">{r.maker} {r.model} <span className="font-normal text-slate-400">{r.year}年</span></span>
                  <span className="text-sm text-slate-500">{r.mileage_km.toLocaleString('ja-JP')}km / {r.prefecture} / {COND[r.condition] ?? r.condition}</span>
                  <span className="ml-auto text-xs text-slate-400">{new Date(r.created_at).toLocaleString('ja-JP')}</span>
                </div>

                {/* 連絡先 */}
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                  {r.contact_name && <span className="inline-flex items-center gap-1"><User className="h-3.5 w-3.5 text-slate-400" />{r.contact_name}</span>}
                  {r.contact_phone && <a href={`tel:${r.contact_phone}`} className="inline-flex items-center gap-1 text-navy-700 hover:underline"><Phone className="h-3.5 w-3.5" />{r.contact_phone}</a>}
                  {r.contact_email && <a href={`mailto:${r.contact_email}`} className="inline-flex items-center gap-1 text-accent-600 hover:underline"><Mail className="h-3.5 w-3.5" />{r.contact_email}</a>}
                  {r.user_id && <span className="rounded-full bg-gold-100 px-2 py-0.5 text-xs font-bold text-gold-600">会員</span>}
                  {r.source === 'kaitori_lp' && <span className="rounded-full bg-navy-50 px-2 py-0.5 text-xs font-bold text-navy-700">買取LPから</span>}
                  {r.ai_price_low && r.ai_price_high && (
                    <span className="text-xs text-slate-500">AI概算: {formatYen(r.ai_price_low)}〜{formatYen(r.ai_price_high)}</span>
                  )}
                </div>
                {r.notes && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-500">備考: {r.notes}</p>}

                {/* 詳細情報 */}
                {(r.grade || r.type_code || r.vin || r.transmission || r.fuel || r.body_type || r.color || r.shaken_until ||
                  r.repair_detail || r.equipment || r.one_owner || r.has_records || r.non_smoking) && (
                  <div className="mt-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {r.grade && <span>グレード: <b className="text-slate-800">{r.grade}</b></span>}
                      {r.type_code && <span>型式: <b className="text-slate-800">{r.type_code}</b></span>}
                      {r.vin && <span>車台番号: <b className="font-mono text-slate-800">{r.vin}</b></span>}
                      {r.transmission && <span>MT/AT: <b className="text-slate-800">{r.transmission}</b></span>}
                      {r.fuel && <span>燃料: <b className="text-slate-800">{r.fuel}</b></span>}
                      {r.body_type && <span>ボディ: <b className="text-slate-800">{r.body_type}</b></span>}
                      {r.color && <span>色: <b className="text-slate-800">{r.color}</b></span>}
                      {r.shaken_until && <span>車検満了: <b className="text-slate-800">{r.shaken_until}</b></span>}
                    </div>
                    {(r.one_owner || r.has_records || r.non_smoking) && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {r.one_owner && <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-700">ワンオーナー</span>}
                        {r.has_records && <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-700">記録簿あり</span>}
                        {r.non_smoking && <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-700">禁煙車</span>}
                      </div>
                    )}
                    {r.repair_detail && <p className="mt-1.5 text-amber-700">修復歴: {r.repair_detail}</p>}
                    {r.equipment && <p className="mt-1.5 whitespace-pre-wrap">装備: {r.equipment}</p>}
                  </div>
                )}

                {/* かんたん問診・売却時期 */}
                {((r.diagnosis && Object.keys(r.diagnosis).length > 0) || r.sell_timing) && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {r.sell_timing && (
                      <span className="rounded-full bg-navy-100 px-2.5 py-0.5 text-xs font-bold text-navy-700">
                        売却時期: {sellTimingLabel(r.sell_timing) ?? r.sell_timing}
                      </span>
                    )}
                    {r.diagnosis && Object.entries(r.diagnosis).map(([k, v]) => {
                      const d = diagnosisLabel(k, v);
                      if (!d) return null;
                      return (
                        <span key={k} className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${d.warn ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>
                          {d.q.replace(/（.*）/, '')}: {d.label}
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* 写真 */}
                {Array.isArray(r.photos) && r.photos.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {r.photos.map((p, i) => (
                      <a key={i} href={p.url} target="_blank" rel="noreferrer" className="group relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.url} alt={p.caption ?? ''} className="h-20 w-24 rounded-lg border border-slate-200 object-cover" />
                        {p.caption && <span className="absolute bottom-0.5 left-0.5 rounded bg-black/55 px-1 py-0.5 text-[9px] font-bold text-white">{p.caption}</span>}
                      </a>
                    ))}
                  </div>
                )}

                {/* 買取→ダイレクト移行 */}
                {r.listing_id ? (
                  <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-500">
                    ダイレクト出品済み
                  </p>
                ) : (
                  <Link href={`/sell?fromAppraisal=${r.id}`} className="mt-2 inline-flex items-center gap-1 rounded-lg border border-gold-200 bg-gold-50 px-3 py-1.5 text-xs font-bold text-gold-600 hover:bg-gold-100">
                    この情報でダイレクト出品を作成 →
                  </Link>
                )}

                <HqPricingPanel r={r} />

                {/* 買取保証審査への連携 */}
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  {sentToBuyback.has(r.id) ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-navy-50 px-2.5 py-0.5 text-xs font-bold text-navy-700">買取審査へ送信済み</span>
                  ) : hasPrice ? (
                    <form action={sendAppraisalToBuyback}>
                      <input type="hidden" name="id" value={r.id} />
                      <button type="submit" className="rounded-lg border border-navy-200 bg-white px-3 py-1.5 text-xs font-bold text-navy-700 hover:bg-navy-50">買取審査へ送る</button>
                    </form>
                  ) : (
                    <span className="text-xs font-bold text-slate-400">確定額を入力すると買取審査へ送れます</span>
                  )}
                  <span className="text-xs text-slate-400">提示した買取保証額（なければ確定額・AI概算から算出）で、「買取保証審査」へ送ります。</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
