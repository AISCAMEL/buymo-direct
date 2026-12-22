import { YenInput } from '@/components/YenInput';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { SupabaseJourneyRepo } from '@/lib/seller-journey/live';
import { journeyConfig } from '@/lib/seller-journey/config';
import { STAGE_LABEL, deadlines, photoChecklist, daysLeft, TIMING_LABEL } from '@/lib/seller-journey/core';
import { quoteDefaults } from '@/lib/hq-pricing';
import { formatYen } from '@/lib/format';
import { mailErrorJa } from '@/lib/email-error';
import {
  presentOfferAction, importPhotosAction, addStaffPhotoAction, reviewPhotoAction, presentTermsAction,
  startListingAction, markSoldAction, stopAction, updateCareAction,
} from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: '査定提示〜出品の案件' };

const fmt = (s: string | null | undefined) => (s ? new Date(s).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const ERR: Record<string, string> = {
  ok: '保存しました', not_ready: 'データベースの表がまだありません（SUPABASE_DB_URL の登録と再デプロイが必要です）', disabled: '機能フラグが off です',
  guarantee_above_buy: '買取保証額は「今すぐ買取」以下にしてください', list_below_buy: '出品価格は「今すぐ買取」以上にしてください', invalid_amount: '3つの金額を入力してください',
  photos_missing: '写真がそろっていないか、確認待ちの写真があります', not_agreed: 'お客様の合意がまだです（合意なしに出品しません）', conflict: 'ほかの操作と重なりました。もう一度お試しください',
  consent_required: '代理登録の了承にチェックしてください', invalid_url: '写真のURLは https:// で始まるものを入れてください', not_allowed: 'この状態ではできない操作です', terminal: 'この案件は終了しています',
};

export default async function JourneyAdminPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ r?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const { r } = await searchParams;
  const repo = new SupabaseJourneyRepo();
  const cfg = journeyConfig();
  const ready = await repo.ready();
  const svc = createServiceClient() as any;
  const { data: a } = await svc.from('appraisal_requests').select('*').eq('id', id).maybeSingle();
  if (!a) notFound();
  const j = ready ? await repo.getJourney(id) : null;
  const { data: offers } = ready ? await svc.from('appraisal_offers').select('version, snapshot, presented_by, presented_at, superseded_at').eq('appraisal_id', id).order('version', { ascending: false }) : { data: [] };
  const { data: events } = ready && j ? await svc.from('seller_journey_events').select('type, actor, payload, at').eq('journey_id', j.id).order('at', { ascending: false }).limit(100) : { data: [] };
  const { data: notices } = ready && j ? await svc.from('seller_journey_notices').select('dedupe_key, channel, status, last_error, created_at').eq('journey_id', j.id).order('created_at', { ascending: false }).limit(60) : { data: [] };
  const presenterIds = [...new Set((offers ?? []).map((x: any) => x.presented_by).filter(Boolean))];
  const { data: people } = presenterIds.length ? await svc.from('profiles').select('id, display_name').in('id', presenterIds) : { data: [] };
  const nameOf = (uid: string | null) => (uid ? (people ?? []).find((p: any) => p.id === uid)?.display_name ?? uid.slice(0, 8) : '—');
  const def = quoteDefaults(a);
  const o = j?.offer ?? null;
  const dl = o ? deadlines(o, j!.listing_started_at) : null;
  const check = j ? photoChecklist(j.photos) : null;
  const now = new Date();
  const car = `${a.year}年 ${a.maker} ${a.model}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/seller-journeys" className="text-sm text-navy-600 hover:underline">← 一覧</Link>
        <h1 className="text-xl font-bold">{car}</h1>
        {j && <span className="rounded-full bg-navy-50 px-2 py-0.5 text-xs font-bold text-navy-700">{STAGE_LABEL[j.stage]}</span>}
        {j && !j.pilot && cfg.mode === 'pilot' && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700">試験運用外（お客様には非表示）</span>}
      </div>
      {r && <p className={`rounded-lg px-3 py-2 text-sm ${r === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{ERR[r] ?? `できませんでした（${r}）`}</p>}
      {!ready && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{ERR.not_ready}。この画面の操作は、表ができるまで使えません。</p>}
      <p className="text-xs text-slate-500">機能フラグ：{cfg.mode}／金額の有効期限 {cfg.offerValidDays}日／出品・保証期間 {cfg.listingDays}日／保証を使うか決める期限 {cfg.claimDays}日／条件の版 {cfg.termsVersion}</p>

      <section className="card space-y-3 p-4">
        <h2 className="font-bold">1. 3つの金額を提示{o ? '（再提示すると前の提示は履歴に残り、最新だけ有効）' : ''}</h2>
        <p className="text-xs text-slate-500">お客様：{a.contact_name ?? '—'}／会員：{a.user_id ? 'あり' : 'なし（リンクから本人のアカウントに紐づきます）'}／地域：{a.prefecture ?? '—'}</p>
        <form action={presentOfferAction} className="grid gap-3 sm:grid-cols-4">
          <input type="hidden" name="id" value={id} />
          <label className="text-sm">今すぐ買取<YenInput name="buy" min={1} defaultValue={o?.buyPrice ?? def?.low} required /></label>
          <label className="text-sm">Direct 出品価格<YenInput name="list" min={1} defaultValue={o?.listPrice ?? def?.direct} required /></label>
          <label className="text-sm">買取保証額（承認者＝あなた）<YenInput name="guarantee" min={1} defaultValue={o?.guaranteePrice ?? def?.guarantee} required /></label>
          <label className="flex items-end gap-2 text-sm"><select name="pilot" className="input" defaultValue="on"><option value="on">試験運用（お客様に表示）</option><option value="off">担当者だけで確認</option></select></label>
          <button className="btn-primary sm:col-span-4" disabled={!ready}>この内容で提示する（LINE・メール・マイページでお知らせ）</button>
        </form>
        {o && (
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            <div>今すぐ買取：<b>{formatYen(o.buyPrice)}</b></div>
            <div>出品価格：<b>{formatYen(o.listPrice)}</b> → 手元残額（見込み）<b>{formatYen(o.netIfSold)}</b>（差額 {o.diffVsBuy >= 0 ? '+' : ''}{formatYen(o.diffVsBuy)}）</div>
            <div>買取保証額：<b>{formatYen(o.guaranteePrice)}</b>（手元 {formatYen(o.netIfGuarantee)}）</div>
            <div>金額の有効期限：{fmt(dl?.offerValidUntil)}（{daysLeft(o.validUntil, now)}日）</div>
            <ul className="list-disc pl-5 text-xs text-slate-500 sm:col-span-2">{o.basis.map((b) => <li key={b}>{b}</li>)}</ul>
          </div>
        )}
        {(offers ?? []).length > 0 && (
          <details className="text-xs" open><summary className="cursor-pointer text-slate-500">提示の履歴（{offers.length}件）</summary>
            <ul className="mt-1 space-y-1">{offers.map((x: any) => <li key={x.version}>第{x.version}版 {fmt(x.presented_at)}（提示・保証額の承認：{nameOf(x.presented_by)}）：買取 {formatYen(x.snapshot.buyPrice)}／出品 {formatYen(x.snapshot.listPrice)}／保証 {formatYen(x.snapshot.guaranteePrice)}{x.superseded_at ? '（無効）' : '（有効）'}</li>)}</ul>
          </details>
        )}
        {j && <p className="text-sm">お客様の選択：<b>{j.choice ?? 'まだ'}</b>{j.choice_at ? `（${fmt(j.choice_at)}）` : ''}</p>}
      </section>

      {j && ['photos', 'terms', 'agreed', 'listing'].includes(j.stage) && (
        <section className="card space-y-3 p-4">
          <h2 className="font-bold">2. 写真（不足：{check!.missing.length ? check!.missing.join('・') : 'なし'}／確認待ち {check!.pendingReview}枚）</h2>
          <form action={importPhotosAction}><input type="hidden" name="id" value={id} /><button className="btn-outline text-sm">査定で受け取った写真を取り込む（車検証は除く）</button></form>
          <form action={addStaffPhotoAction} className="grid gap-2 sm:grid-cols-4">
            <input type="hidden" name="id" value={id} />
            <input name="url" placeholder="写真のURL（https://…）" className="input sm:col-span-2" required />
            <input name="caption" placeholder="写真の種類（例：メーター）" className="input" />
            <select name="via" className="input"><option value="line">LINEで受け取り</option><option value="email">メールで受け取り</option><option value="visit">訪問・来店で撮影</option></select>
            <label className="text-xs sm:col-span-3"><input type="checkbox" name="consent" /> お客様から、受け取った写真を出品用に登録してよいと了承を得た（ナンバー・位置情報・人物が写っていないことを確認した）</label>
            <button className="btn-outline text-sm">代理で登録</button>
          </form>
          <div className="grid gap-3 sm:grid-cols-3">
            {j.photos.map((p) => (
              <form key={p.url} action={reviewPhotoAction} className="space-y-1 rounded-lg border p-2 text-xs">
                <input type="hidden" name="id" value={id} /><input type="hidden" name="url" value={p.url} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={p.caption ?? ''} className="h-28 w-full rounded object-cover" />
                <input name="caption" defaultValue={p.caption ?? ''} className="input w-full text-xs" />
                <p>{p.source === 'customer' ? 'お客様' : p.source === 'staff' ? '担当者の代理登録' : '査定時に受領'}／{p.review === 'approved' ? '確認済み' : p.review === 'rejected' ? '使わない' : '確認待ち'}</p>
                <div className="flex gap-1"><button name="review" value="approved" className="btn-outline px-2 py-1 text-xs">公開OK</button><button name="review" value="rejected" className="btn-outline px-2 py-1 text-xs">使わない</button></div>
              </form>
            ))}
          </div>
        </section>
      )}

      {j && ['photos', 'terms', 'agreed', 'listing'].includes(j.stage) && (
        <section className="card space-y-3 p-4">
          <h2 className="font-bold">3. 出品条件の提示・合意・出品</h2>
          {j.terms && (
            <div className="text-sm">
              <p>第{j.terms.version}版：出品価格 {formatYen(j.terms.listPrice)}／{j.terms.listingDays}日／手元残額（見込み）{formatYen(j.terms.netIfSold)}／保証 {formatYen(j.terms.guaranteePrice)}</p>
              <p className={j.agreed_version === j.terms.version ? 'text-emerald-700' : 'text-amber-700'}>
                {j.agreed_version === j.terms.version ? `お客様の合意済み（${fmt(j.agreed_at)}）` : j.agreed_version ? `第${j.agreed_version}版に合意済み・最新版は合意待ち` : 'お客様の合意待ち（合意なしに出品しません）'}
              </p>
            </div>
          )}
          <form action={presentTermsAction} className="flex flex-wrap gap-2">
            <input type="hidden" name="id" value={id} />
            <YenInput name="list" min={1} placeholder={`出品価格（空なら ${formatYen(j.terms?.listPrice ?? o!.listPrice)}）`} />
            <button className="btn-outline text-sm">{j.terms ? '条件を変更して再提示（再合意が必要）' : '出品条件を提示する'}</button>
          </form>
          {j.stage === 'agreed' && (
            <form action={startListingAction} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={id} />
              <Link href={`/sell?fromAppraisal=${id}`} className="btn-outline text-sm">出品ページを作る（査定の情報を引き継ぎ）</Link>
              <input name="listing_id" placeholder="作成した出品のID" className="input" />
              <button className="btn-primary text-sm">出品開始にする</button>
            </form>
          )}
          {j.stage === 'listing' && (
            <div className="flex flex-wrap gap-2">
              <form action={markSoldAction}><input type="hidden" name="id" value={id} /><button className="btn-primary text-sm">成約にする（お客様が価格・条件に同意済みのとき）</button></form>
            </div>
          )}
        </section>
      )}

      {j && (
        <section className="card space-y-3 p-4">
          <h2 className="font-bold">4. 出品中のケア</h2>
          {dl?.listingUntil && <p className="text-sm">出品期限：{fmt(dl.listingUntil)}（残り {daysLeft(dl.listingUntil, now)}日）／保証を使うか決める期限：{fmt(dl.claimUntil)}</p>}
          <form action={updateCareAction} className="grid gap-2 sm:grid-cols-5">
            <input type="hidden" name="id" value={id} />
            <label className="text-sm">次回連絡日<input type="date" name="next" className="input w-full" defaultValue={j.next_contact_at ? new Date(new Date(j.next_contact_at).getTime() + 9 * 3600_000).toISOString().slice(0, 10) : ''} /></label>
            <label className="text-sm">閲覧<input name="views" className="input w-full" defaultValue={j.stats.views ?? 0} /></label>
            <label className="text-sm">問い合わせ<input name="inquiries" className="input w-full" defaultValue={j.stats.inquiries ?? 0} /></label>
            <label className="text-sm">価格の相談<input name="offers" className="input w-full" defaultValue={j.stats.offers ?? 0} /></label>
            <button className="btn-outline self-end text-sm">保存</button>
          </form>
          <form action={stopAction} className="flex flex-wrap gap-2">
            <input type="hidden" name="id" value={id} />
            <input name="reason" placeholder="停止の理由（他で売れた・お客様のご都合 など）" className="input flex-1" />
            <button className="btn-outline text-sm text-red-700">停止する（リマインダーも止まる）</button>
          </form>
          {j.buy_intent && (
            <p className="rounded-lg bg-gold-50 px-3 py-2 text-sm">次は買いたい：{[j.buy_intent.maker, j.buy_intent.model].filter(Boolean).join(' ') || '指定なし'}／予算 {j.buy_intent.budgetMax ? formatYen(j.buy_intent.budgetMax) : '未定'}／{TIMING_LABEL[j.buy_intent.timing]}／ローン事前確認 {j.buy_intent.loanPrecheck ? '希望' : 'なし'}／新着通知 {j.buy_intent.notifyConsent ? '同意' : 'なし'}{j.buy_intent.note ? `／${j.buy_intent.note}` : ''}</p>
          )}
        </section>
      )}

      {j && (
        <section className="card grid gap-4 p-4 text-xs sm:grid-cols-2">
          <div><h3 className="mb-1 font-bold">出来事</h3><ul className="space-y-0.5">{(events ?? []).map((e: any, i: number) => <li key={i}>{fmt(e.at)}　{e.actor === 'customer' ? 'お客様' : e.actor === 'staff' ? '担当者' : '自動'}：{e.type}</li>)}</ul></div>
          <div><h3 className="mb-1 font-bold">お知らせの送信</h3><ul className="space-y-0.5">{(notices ?? []).map((n: any) => <li key={n.dedupe_key}>{fmt(n.created_at)}　{n.channel}：{n.status}{n.last_error ? `（${mailErrorJa(n.last_error)}）` : ''}　<span className="text-slate-400">{n.dedupe_key.split(':').slice(2, 4).join(':')}</span></li>)}</ul>
            <p className="mt-1 text-slate-500">失敗した送信は <Link href="/admin/inquiries" className="underline">申込の一元管理</Link> の「送信失敗」から再送できます。</p></div>
        </section>
      )}
    </div>
  );
}
