import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ClipboardList, CheckCircle2, Building2, Handshake, Lock, Banknote, ShieldCheck } from 'lucide-react';
import { initialLadder } from '@/lib/hq-pricing';
import { appraisalDisplay, appraisalBadge, validRange } from '@/lib/appraisal-display';
import { createClient } from '@/lib/supabase/server';
import { formatYen } from '@/lib/format';
import { PREFECTURES } from '@/lib/constants';
import { CATALOG_MAKERS } from '@/lib/vehicle-catalog';
import { requestAppraisal, chooseBuyback } from './actions';
import { journeyConfig } from '@/lib/seller-journey/config';
import { visibleToCustomer } from '@/lib/seller-journey/service';
import { STAGE_LABEL, type Stage } from '@/lib/seller-journey/core';

export const dynamic = 'force-dynamic';
export const metadata = { title: '無料車両査定' };

const MAKERS = CATALOG_MAKERS;
const CONDITIONS = [
  { value: 'excellent', label: '極上（無傷・無修復）' },
  { value: 'good', label: '良好（小傷あり）' },
  { value: 'fair', label: '普通（修復歴なし）' },
  { value: 'poor', label: '難あり（修復歴・不具合あり）' },
];

const RESULT: Record<string, { ok: boolean; text: string }> = {
  sent: { ok: true, text: '査定のご依頼を受け付けました。金額が決まりしだいお知らせします。' },
  input: { ok: false, text: '入力内容をご確認ください（車種名・年式・走行距離）。' },
  contact: { ok: false, text: 'ご登録のメールアドレスまたは電話番号が、架空または使えないもののようです。登録内容をご確認のうえ、お問い合わせフォームからご連絡ください。' },
  error: { ok: false, text: '査定のご依頼を保存できませんでした。時間をおいてもう一度お試しいただくか、お電話（050-1721-5674）でご連絡ください。' },
};

export default async function AppraisalPage({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const { r: resultKey } = await searchParams;
  const result = resultKey && Object.prototype.hasOwnProperty.call(RESULT, resultKey) ? RESULT[resultKey] : null;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/dashboard/appraisal');

  const { data: requests } = await (supabase as any)
    .from('appraisal_requests')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  const currentYear = new Date().getFullYear();

  // 査定提示〜出品の新しい流れ（試験運用の案件だけ）。表がまだ無ければ従来どおり
  const journeys = new Map<string, Stage>();
  const ids = (requests ?? []).map((r: { id: string }) => r.id);
  if (ids.length) {
    try {
      const { createServiceClient } = await import('@/lib/supabase/service');
      const { data: js, error } = await (createServiceClient() as any).from('seller_journeys').select('appraisal_id, stage, pilot, offer').in('appraisal_id', ids);
      const cfg = journeyConfig();
      if (!error) for (const j of js ?? []) if (j.offer && visibleToCustomer(j, cfg)) journeys.set(j.appraisal_id, j.stage);
    } catch { /* 従来どおり表示 */ }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div className="flex items-center gap-2">
        <ClipboardList className="h-6 w-6 text-navy-400" />
        <h1 className="text-2xl font-black">無料車両査定</h1>
      </div>

      {result && (
        <p role={result.ok ? 'status' : 'alert'} className={`rounded-xl px-4 py-3 text-sm font-bold ${result.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{result.text}</p>
      )}

      {/* 申込状況はこちら（LINE の「進み具合を見る」から旧URLで来た方のため、いちばん上に出す） */}
      <a href="/status" className="card flex items-center justify-between gap-3 border-accent-200 bg-accent-50 p-4 hover:bg-accent-100">
        <span><b className="text-navy-800">お申し込みの進み具合を見る</b><br /><span className="text-sm text-slate-600">受付・査定中・査定額のお知らせ・ご契約・ご入金の状況</span></span>
        <span className="text-accent-700" aria-hidden="true">→</span>
      </a>

      {/* How it works */}
      <div className="card p-5">
        <h2 className="mb-4 font-bold text-slate-700">査定の流れ</h2>
        <div className="grid grid-cols-3 gap-4 text-center text-sm">
          {[
            { step: '1', label: '情報入力', desc: '車両情報・状態を入力' },
            { step: '2', label: 'AI査定', desc: '相場データで自動算出' },
            { step: '3', label: '担当者が見直して提示', desc: 'LINE・マイページ・メールでお知らせ' },
          ].map(({ step, label, desc }) => (
            <div key={step} className="space-y-1">
              <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-full bg-navy-600 text-sm font-black text-white">{step}</div>
              <p className="font-bold">{label}</p>
              <p className="text-xs text-slate-400">{desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Request form */}
      <form action={requestAppraisal} className="card p-5 space-y-4">
        <h2 className="font-bold">査定を依頼する</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-bold">メーカー</label>
            <select name="maker" required className="input w-full">
              {MAKERS.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold">車種名</label>
            <input name="model" required className="input w-full" placeholder="例: プリウス" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold">年式</label>
            <input name="year" type="number" required min="1990" max={currentYear} className="input w-full" placeholder={String(currentYear - 3)} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold">走行距離（km）</label>
            <input name="mileage_km" type="number" required min="0" className="input w-full" placeholder="例: 35000" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold">所在地（都道府県）</label>
            <select name="prefecture" required className="input w-full">
              {PREFECTURES.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold">車両の状態</label>
            <select name="condition" className="input w-full">
              {CONDITIONS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm font-bold">備考・特記事項（任意）</label>
          <textarea name="notes" rows={2} className="input w-full" placeholder="オプション装備、気になる箇所など" />
        </div>
        <button type="submit" className="btn-accent">無料で査定を依頼する</button>
        <p className="text-xs text-slate-400">査定結果は最短当日中に、このページ・メール・LINE（連携済みの方）でお知らせします。費用は一切かかりません。</p>
      </form>

      {/* Past requests */}
      {(requests ?? []).length > 0 && (
        <div className="space-y-3">
          <h2 className="font-bold">過去の査定依頼</h2>
          {(requests ?? []).map((r: any) => {
            // 状態バッジと金額の表示は同じ判定から出す（査定中に前回の金額を出さない・金額の無い「査定完了」を出さない）
            const d = appraisalDisplay(r);
            const s = appraisalBadge(d);
            return (
              <div key={r.id} className="card p-4 flex items-start gap-4">
                <div className="flex-1">
                  <p className="font-bold">{r.maker} {r.model} {r.year}年</p>
                  <p className="text-sm text-slate-500">{r.mileage_km.toLocaleString()}km / {r.prefecture}</p>
                  <p className="text-xs text-slate-400">申請日: {r.created_at?.slice(0, 10)}</p>
                  {journeys.has(r.id) ? (
                    <Link href={`/dashboard/appraisal/${r.id}`} className="mt-3 flex items-center justify-between rounded-xl border border-gold-200 bg-gold-50 px-4 py-3 text-sm font-bold text-navy-800 hover:bg-gold-100">
                      <span>査定結果とお手続き（{STAGE_LABEL[journeys.get(r.id)!]}）</span><span aria-hidden="true">→</span>
                    </Link>
                  ) : (() => {
                    const first = validRange(r.ai_price_low, r.ai_price_high) ? initialLadder(r) : null;
                    if (d.kind === 'quote') {
                      const q = d.quote;
                      const sell = (deal: 'direct' | 'escrow') => `/sell?fromAppraisal=${r.id}&deal=${deal}`;
                      return (
                        <div className="mt-3 space-y-3 rounded-xl border border-navy-100 bg-navy-50/50 p-4">
                          <p className="flex items-center gap-1.5 text-sm font-black text-navy-800"><Building2 className="h-4 w-4 text-navy-500" />担当者の査定結果（詳しい情報と写真で見直しました）</p>
                          <dl className="space-y-1.5 text-sm tabular-nums">
                            <div className="flex justify-between gap-2"><dt className="text-slate-500">市場の販売相場（参考）</dt><dd>{formatYen(q.market)}</dd></div>
                            <div className="flex justify-between gap-2"><dt className="font-bold text-navy-800">ダイレクト販売の推奨価格</dt><dd className="text-lg font-black text-gold-600">{formatYen(q.direct)}</dd></div>
                            <div className="flex justify-between gap-2"><dt className="font-bold text-navy-800">すぐ買取</dt><dd className="text-lg font-black text-navy-800">{formatYen(q.buyLower)}〜{formatYen(q.buyUpper)}</dd></div>
                            {q.guarantee > 0 && <div className="flex justify-between gap-2"><dt className="text-slate-500">買取保証（30日売れなかったとき）</dt><dd>{formatYen(q.guarantee)}</dd></div>}
                          </dl>
                          {first && (
                            <p className="text-xs text-slate-500">はじめのAI査定：すぐ買取 {formatYen(first.aiLower)}〜{formatYen(first.aiUpper)}／ダイレクト {formatYen(first.direct)}</p>
                          )}
                          {q.comment && <p className="whitespace-pre-wrap rounded-lg bg-white px-3 py-2 text-sm text-slate-700">担当者より：{q.comment}</p>}

                          {!r.listing_id && (
                            <div className="grid gap-2 sm:grid-cols-3">
                              {r.customer_choice === 'buyback' ? (
                                <span className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2.5 text-sm font-black text-emerald-700"><CheckCircle2 className="h-4 w-4" />買取を申し込み済み</span>
                              ) : (
                                <form action={chooseBuyback}>
                                  <input type="hidden" name="id" value={r.id} />
                                  <button type="submit" className="btn-primary w-full justify-center py-2.5 text-sm"><Banknote className="h-4 w-4" />すぐ買取を申し込む</button>
                                </form>
                              )}
                              <Link href={sell('direct')} className="btn-gold justify-center py-2.5 text-sm"><Handshake className="h-4 w-4" />直接やりとりで出品（0円）</Link>
                              <Link href={sell('escrow')} className="btn-outline justify-center py-2.5 text-sm"><Lock className="h-4 w-4" />エスクローで出品</Link>
                            </div>
                          )}
                          <p className="text-[11px] leading-relaxed text-slate-400">
                            エスクローで売る場合の受け取り目安は {formatYen(q.escrowNet)}（売り手のエスクロー手数料 {formatYen(q.escrowFee)} を差し引いた目安。エスクロー手数料は買い手・売り手の双方が同額をご負担します）。
                            {q.guarantee > 0 && <> <ShieldCheck className="inline h-3 w-3" /> ダイレクト販売に出して30日売れなかったときは、買取保証の金額で買い取ります。</>}
                          </p>
                        </div>
                      );
                    }
                    if (d.kind === 'ended') {
                      return (
                        <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
                          {d.outcome === 'won' ? 'ご成約いただきました。お手続きは担当者からご案内します。' : d.outcome === 'lost' ? '今回は見送りとなりました。またいつでもご相談ください。' : 'この査定の対応は完了しました。'}
                          {d.range && d.outcome !== 'lost' && <> （ご提示した金額：{formatYen(d.range.low)}〜{formatYen(d.range.high)}）</>}
                        </p>
                      );
                    }
                    if (d.kind === 'range') {
                      return (
                        <div className="mt-2 rounded-lg bg-emerald-50 px-3 py-2">
                          <div className="flex items-center gap-1.5">
                            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                            <span className="font-black text-emerald-700">推定価格: {formatYen(d.low)} 〜 {formatYen(d.high)}</span>
                          </div>
                        </div>
                      );
                    }
                    if (d.kind === 'checking') {
                      return (
                        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
                          担当者が金額を確認しています。確定しだい、LINE・このページ・メールでお知らせします。
                          お急ぎの場合はお電話（050-1721-5674）でもお問い合わせいただけます。
                        </p>
                      );
                    }
                    return (
                      <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
                        {d.reviewing ? '担当者が情報と写真を確認しています。' : 'お申し込みを受け付けました。'}
                        金額が決まりしだい、LINE・このページ・メールでお知らせします。
                        {d.ai && <> （はじめのAI査定：すぐ買取 {formatYen(d.ai.low)}〜{formatYen(d.ai.high)}・参考）</>}
                      </p>
                    );
                  })()}
                  {/* 買取 → ダイレクトへの切り替え */}
                  {journeys.has(r.id) ? null : r.listing_id ? (
                    <Link href={`/listings/${r.listing_id}`} className="mt-2 inline-block text-xs font-bold text-navy-600 hover:underline">
                      ダイレクト出品を見る →
                    </Link>
                   ) : d.kind === 'quote' || (d.kind === 'ended' && d.outcome !== 'lost') ? null : (
                    <Link href={`/sell?fromAppraisal=${r.id}`} className="mt-2 inline-flex items-center gap-1 rounded-lg border border-gold-200 bg-gold-50 px-3 py-1.5 text-xs font-bold text-gold-600 hover:bg-gold-100">
                      この情報でダイレクト販売に出品する →
                    </Link>
                  )}
                </div>
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${s.cls}`}>{s.label}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
