import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/service';
import { PendingSubmitButton } from '@/components/admin/PendingSubmitButton';
import { YenInput } from '@/components/YenInput';
import { PREFECTURES } from '@/lib/constants';
import { parseInquiryResult } from '@/lib/leads/admin-result';
import { LISTING_LABEL, OMAKASE_COLS, omakaseCar, omakaseListingId, omakaseUserId, publicListingUrl, type OmakaseApp, type OmakaseListing } from '@/lib/omakase';
import { leadOfApp } from '@/lib/omakase-db';
import { liveAllowed } from '@/lib/ops-core/env';
import { NOTIFY_ON } from '@/lib/ops-core/service';
import { nextStatuses, statusLabel, type ApplicationEvent } from '@/lib/ops-core/types';
import { fmt } from '../../inquiries/labels';
import { linkOmakaseListing, linkOmakaseUser, publishOmakaseListing, saveOmakaseListing, setOmakaseStatus } from '../actions';
import { PhotoUpload } from './PhotoUpload';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'おまかせ出品の詳細', robots: { index: false, follow: false } };

type Listing = OmakaseListing & { maker: string; model: string; year: number; mileage_km: number; price: number; prefecture: string; description: string | null; listing_images: { id: string; url: string; sort_order: number }[] };
const card = 'space-y-3 rounded-lg border bg-white p-4';
const field = 'grid gap-1 text-xs font-bold text-slate-600';
const input = 'w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-base font-normal text-slate-900';
const btn = 'min-h-9 rounded border px-3 py-1.5 text-xs font-bold hover:bg-slate-50';

export default async function AdminOmakaseDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ r?: string }> }) {
  const { user: admin } = await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !liveAllowed()) notFound();
  const result = parseInquiryResult((await searchParams).r);
  const db = createServiceClient();
  const { data } = await db.from('ops_applications').select(`${OMAKASE_COLS}, prefecture`).eq('id', id).eq('kind', 'omakase').maybeSingle();
  if (!data) notFound();
  const a = data as unknown as OmakaseApp & { prefecture: string | null };
  const userId = omakaseUserId(a);
  const listingId = omakaseListingId(a);
  const [lead, events, account, profile, listingR] = await Promise.all([
    leadOfApp(id, db).catch(() => null),
    db.from('ops_application_events').select('*').eq('application_id', id).order('at', { ascending: false }),
    userId ? db.auth.admin.getUserById(userId) : null,
    userId ? db.from('profiles').select('display_name').eq('id', userId).maybeSingle() : null,
    listingId ? db.from('listings').select('id, title, status, seller_id, maker, model, year, mileage_km, price, prefecture, description, listing_images(id, url, sort_order)').eq('id', listingId).maybeSingle() : null,
  ]);
  const l = (listingR?.data ?? null) as unknown as Listing | null;
  const images = [...(l?.listing_images ?? [])].sort((x, y) => x.sort_order - y.sort_order);
  const editable = !l || ['draft', 'active', 'closed'].includes(l.status);
  const url = publicListingUrl(l);

  return (
    <div className="space-y-4 text-sm">
      <Link href="/admin/omakase" className="inline-flex min-h-11 items-center text-teal-700 underline">‹ おまかせ出品の一覧に戻る</Link>
      {result && <p role="status" className={`rounded-lg border p-3 ${result.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`}>{result.msg}</p>}

      <section className={card}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">No.{a.no}・{fmt(a.created_at)}</span>
          <span className="ml-auto rounded bg-teal-50 px-2 py-0.5 text-xs font-bold text-teal-800" data-part="omakase-status">{statusLabel('omakase', a.status)}</span>
        </div>
        <h1 className="text-xl font-bold">{a.name} 様　{omakaseCar(a)}</h1>
        <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 [&>dt]:text-slate-500">
          <dt>電話</dt><dd>{a.phone ? <a className="text-teal-700 underline" href={`tel:${a.phone}`}>{a.phone}</a> : '—'}</dd>
          <dt>メール</dt><dd className="break-all">{a.email ? <a className="text-teal-700 underline" href={`mailto:${a.email}`}>{a.email}</a> : '—'}</dd>
          <dt>地域</dt><dd>{a.prefecture ?? '—'}</dd>
          <dt>走行距離</dt><dd>{a.vehicle.mileage_km ? `${a.vehicle.mileage_km.toLocaleString('ja-JP')}km` : '—'}</dd>
          <dt>売りたい時期</dt><dd>{a.detail.timing || '—'}</dd>
          <dt>ご希望</dt><dd className="whitespace-pre-wrap">{a.detail.wish || '—'}</dd>
          <dt>車の状態</dt><dd className="whitespace-pre-wrap">{a.vehicle.note || '—'}</dd>
          <dt>受付番号</dt><dd>{lead ? <Link className="text-teal-700 underline" href={`/admin/inquiries/${lead.id}`}>{lead.case_id ?? '受付の詳細'}</Link> : '受付の記録なし'}</dd>
        </dl>
      </section>

      <section className={card}>
        <h2 className="font-bold">状態を変える</h2>
        {nextStatuses('omakase', a.status).includes('listed') && !url && <p className="rounded bg-amber-50 p-2 text-xs text-amber-900">公開中の出品がまだ紐付いていません。先に下で出品を公開すると、お客様のマイページに出品ページへのリンクが出ます。</p>}
        <div className="flex flex-wrap gap-2">
          {nextStatuses('omakase', a.status).map((s) => (
            <form key={s} action={setOmakaseStatus}>
              <input type="hidden" name="id" value={a.id} /><input type="hidden" name="to" value={s} />
              <PendingSubmitButton className={btn} pendingText="変更しています…">「{statusLabel('omakase', s)}」にする{a.email && NOTIFY_ON.omakase.includes(s) ? '（メールあり）' : ''}</PendingSubmitButton>
            </form>
          ))}
          {!nextStatuses('omakase', a.status).length && <p className="text-slate-500">この申込は終了しています。</p>}
        </div>
      </section>

      <section className={card}>
        <h2 className="font-bold">お客様のアカウント</h2>
        {userId ? <p data-part="omakase-user">{(profile?.data as { display_name?: string } | null)?.display_name ?? '（名前なし）'}　<span className="break-all text-slate-600">{account?.data?.user?.email ?? 'アカウントが見つかりません'}</span></p> : <p className="text-amber-800">まだ紐付いていません。お客様が申込と同じメールで会員登録・ログインすると、自動で紐付きます。</p>}
        <details open={!userId}>
          <summary className="cursor-pointer text-xs text-slate-500">{userId ? '別の会員に変える' : '会員をメールで探して紐付ける'}</summary>
          <form action={linkOmakaseUser} className="mt-2 flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={a.id} />
            <label className={`${field} min-w-0 flex-1`}>会員のメールアドレス<input name="email" type="email" required defaultValue={userId ? '' : a.email ?? ''} className={input} /></label>
            <PendingSubmitButton className={btn} pendingText="探しています…">紐付ける</PendingSubmitButton>
          </form>
        </details>
      </section>

      <section className={card}>
        <h2 className="font-bold">出品</h2>
        {listingId && !l && <p className="text-red-700">紐付けた出品が見つかりません（削除された可能性があります）。作り直すか、別の出品を紐付けてください。</p>}
        {l && (
          <>
            <p data-part="omakase-listing"><Link href={`/listings/${l.id}`} className="font-bold text-teal-700 underline">{l.title}</Link>　{LISTING_LABEL[l.status] ?? l.status}・写真{images.length}枚</p>
            {userId && l.seller_id !== userId && <p className="rounded bg-amber-50 p-2 text-xs text-amber-900">この出品の出品者は、申込のお客様とは別のアカウントです。お客様の「出品中の車」には出ません。</p>}
            {images.length > 0 && (
              <ul className="flex gap-2 overflow-x-auto">{images.map((i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <li key={i.id} className="shrink-0"><img src={i.url} alt="" loading="lazy" className="h-20 w-28 rounded object-cover" /></li>
              ))}</ul>
            )}
            <div className="flex flex-wrap items-start gap-2">
              {editable && <PhotoUpload appId={a.id} listingId={l.id} adminId={admin.id} />}
              {editable && (
                <form action={publishOmakaseListing}>
                  <input type="hidden" name="id" value={a.id} /><input type="hidden" name="to" value={l.status === 'active' ? 'closed' : 'active'} />
                  <PendingSubmitButton className={btn}>{l.status === 'active' ? '出品を非公開にする' : '出品を公開する'}</PendingSubmitButton>
                </form>
              )}
            </div>
          </>
        )}
        {!l && !userId && <p className="text-slate-600">出品はお客様の名義で作ります。先に会員を紐付けてください。</p>}
        {editable && (l || userId) && (
          <details open={!l}>
            <summary className="cursor-pointer font-bold">{l ? '出品の内容を直す' : 'この申込から出品を作る（非公開で作成）'}</summary>
            <form action={saveOmakaseListing} className="mt-3 grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={a.id} />
              <label className={`${field} sm:col-span-2`}>タイトル<input name="title" required maxLength={100} defaultValue={l?.title ?? omakaseCar(a)} className={input} /></label>
              <label className={field}>メーカー<input name="maker" required defaultValue={l?.maker ?? a.vehicle.maker} className={input} /></label>
              <label className={field}>車種<input name="model" required defaultValue={l?.model ?? a.vehicle.model} className={input} /></label>
              <label className={field}>年式（西暦）<input name="year" required inputMode="numeric" defaultValue={l?.year ?? a.vehicle.year ?? ''} className={input} /></label>
              <label className={field}>走行距離（km）<input name="mileage_km" required inputMode="numeric" defaultValue={l?.mileage_km ?? a.vehicle.mileage_km ?? ''} className={input} /></label>
              <div className={field}><span>価格（税込）</span><YenInput name="price" required min={1} defaultValue={l?.price ?? null} aria-label="価格（税込）" className={input} /></div>
              <label className={field}>都道府県<select name="prefecture" required defaultValue={l?.prefecture ?? a.prefecture ?? ''} className={input}><option value="">選んでください</option>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></label>
              <label className={`${field} sm:col-span-2`}>説明（公開されます）<textarea name="description" rows={5} defaultValue={l?.description ?? ''} className={input} /></label>
              <PendingSubmitButton className="btn-accent text-sm sm:col-span-2 sm:w-fit" pendingText="保存しています…">{l ? '内容を保存する' : '非公開で出品を作る'}</PendingSubmitButton>
            </form>
          </details>
        )}
        <details>
          <summary className="cursor-pointer text-xs text-slate-500">{l ? '別の出品に変える' : 'すでにある出品を紐付ける'}</summary>
          <form action={linkOmakaseListing} className="mt-2 flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={a.id} />
            <label className={`${field} min-w-0 flex-1`}>出品ページのURL<input name="listing" required placeholder="https://buymo.me/listings/…" className={input} /></label>
            <PendingSubmitButton className={btn}>紐付ける</PendingSubmitButton>
          </form>
        </details>
      </section>

      <section className={card}>
        <h2 className="font-bold">履歴</h2>
        <ul className="space-y-1 text-xs text-slate-600">
          {((events.data ?? []) as ApplicationEvent[]).map((e) => <li key={e.id}>{fmt(e.at)}　{e.from_status ? `${statusLabel('omakase', e.from_status)} → ` : ''}{statusLabel('omakase', e.to_status)}（{e.actor}）{e.note ? `：${e.note}` : ''}</li>)}
        </ul>
      </section>
    </div>
  );
}
