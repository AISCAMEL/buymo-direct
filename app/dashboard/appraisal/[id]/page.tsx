import { YenInput } from '@/components/YenInput';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { liveCtx } from '@/lib/seller-journey/live';
import { claimByLink, visibleToCustomer } from '@/lib/seller-journey/service';
import { journeyConfig } from '@/lib/seller-journey/config';
import { STAGE_LABEL, canAccess, deadlines, daysLeft, offerExpired, photoChecklist, TIMING_LABEL } from '@/lib/seller-journey/core';
import { jstDate } from '@/lib/seller-journey/messages';
import { formatYen } from '@/lib/format';
import { CATALOG_MAKERS as MAKERS } from '@/lib/vehicle-catalog';
import { chooseAction, agreeAction, guaranteeAction, stopAction, buyIntentAction } from './actions';
import { PhotoUpload } from './PhotoUpload';

export const dynamic = 'force-dynamic';
export const metadata = { title: '査定結果とお手続き', robots: { index: false } };

const MSG: Record<string, string> = {
  ok: '受け付けました。',
  offer_expired: '金額の有効期限が過ぎているため、選べません。あらためて査定をご依頼ください。',
  already_chosen: 'すでにお選びいただいています。',
  terms_changed: '出品条件が変わりました。新しい条件をご確認ください。',
  confirm_required: '「内容を確認しました」にチェックしてください。',
  claim_expired: '買取保証を使うか決める期限が過ぎています。担当者にご相談ください。',
  forbidden: 'この案件は表示・操作できません。',
  conflict: 'ほかの操作と重なりました。もう一度お試しください。',
};

const Money = ({ label, value, note, strong }: { label: string; value: number; note?: string; strong?: boolean }) => (
  <div className="flex items-baseline justify-between gap-3 py-1.5">
    <dt className="text-sm text-slate-600">{label}{note && <span className="block text-xs text-slate-400">{note}</span>}</dt>
    <dd className={`tabular-nums ${strong ? 'text-xl font-black text-navy-800' : 'font-bold'}`}>{formatYen(value)}</dd>
  </div>
);

export default async function AppraisalCasePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string; r?: string }> }) {
  const { id } = await params;
  const { t, r } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent(`/dashboard/appraisal/${id}${t ? `?t=${encodeURIComponent(t)}` : ''}`)}`);
  const { data: prof } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  const isAdmin = (prof as { role?: string } | null)?.role === 'admin';

  const c = await liveCtx();
  const ready = await c.repo.ready();
  // ログインせずに申し込んだ案件：リンク（期限付き・使い捨て）か、同じメールアドレスのアカウントなら、ご本人のアカウントに紐づける
  // メールでの紐づけは、メールアドレスの確認が済んだアカウントだけ（未確認のアドレスでは他人の案件を取れない）
  if (ready && !isAdmin) await claimByLink(c, { id: user.id, isAdmin: false, email: user.email_confirmed_at ? user.email ?? null : null }, id, t ?? null);
  const a = ready ? await c.repo.getAppraisal(id) : null;
  const j = a && canAccess(a, { id: user.id, isAdmin }) ? await c.repo.getJourney(id) : null;
  const cfg = journeyConfig();

  if (!a || !canAccess(a, { id: user.id, isAdmin }) || !j || !visibleToCustomer(j, cfg) || !j.offer) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="text-2xl font-black">査定結果</h1>
        <p className="card p-4 text-sm text-slate-600">{a && !canAccess(a, { id: user.id, isAdmin }) ? MSG.forbidden : 'この案件の詳しい画面はまだご用意していません。査定の結果は「無料車両査定」のページでご確認ください。'}</p>
        <Link href="/dashboard/appraisal" className="btn-outline inline-flex">無料車両査定のページへ</Link>
      </div>
    );
  }

  const o = j.offer;
  const now = new Date();
  const dl = deadlines(o, j.listing_started_at);
  const expired = j.stage === 'offered' && offerExpired(o, now);
  const check = photoChecklist(j.photos);
  const car = `${a.year}年 ${a.maker} ${a.model}`;
  const terms = j.terms;
  const needAgree = terms && j.agreed_version !== terms.version && ['terms', 'listing'].includes(j.stage);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link href="/dashboard/appraisal" className="text-sm text-navy-600 hover:underline">← 無料車両査定</Link>
        <h1 className="mt-1 text-2xl font-black">{car}</h1>
        <p className="mt-1 inline-block rounded-full bg-navy-50 px-3 py-0.5 text-sm font-bold text-navy-700">{STAGE_LABEL[j.stage]}</p>
      </div>
      {r && <p className={`rounded-lg px-3 py-2 text-sm ${r === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`} role="status">{MSG[r] ?? 'うまくいきませんでした。お電話（050-1721-5674）でもお手続きできます。'}</p>}

      {/* 3つの金額 */}
      <section className="card space-y-3 p-5">
        <h2 className="font-bold">査定結果（3つの金額）</h2>
        <dl className="divide-y divide-slate-100">
          <Money label="今すぐ買取" note="この金額で、すぐに買い取ります" value={o.buyPrice} strong />
          <Money label="BUYMO DIRECT の出品価格" note="買い手が払う金額です（お手元に入る金額ではありません）" value={o.listPrice} />
          {o.soldCosts.map((x) => <Money key={x.label} label={`費用：${x.label}`} value={x.amount} />)}
          <Money label="売れたときの手元残額（見込み）" note={`今すぐ買取との差額 ${o.diffVsBuy >= 0 ? '+' : ''}${formatYen(o.diffVsBuy)}`} value={o.netIfSold} strong />
          {o.afterDrop && <Money label={`${o.afterDrop.afterDays}日で${o.afterDrop.percent}%値下げした場合の手元残額（見込み）`} note={`出品価格 ${formatYen(o.afterDrop.listPrice)}／差額 ${o.afterDrop.diffVsBuy >= 0 ? '+' : ''}${formatYen(o.afterDrop.diffVsBuy)}`} value={o.afterDrop.netIfSold} />}
          <Money label="買取保証額" note={`出品から${o.listingDays}日で売れなかったときに、この金額で買い取ります（手元残額の見込み ${formatYen(o.netIfGuarantee)}）`} value={o.guaranteePrice} />
        </dl>
        <details className="text-xs text-slate-500"><summary className="cursor-pointer">計算の根拠</summary><ul className="mt-1 list-disc space-y-0.5 pl-5">{o.basis.map((b) => <li key={b}>{b}</li>)}</ul></details>
        <div className="rounded-lg bg-slate-50 p-3 text-sm">
          <p className="font-bold">3つの期限</p>
          <ul className="mt-1 space-y-0.5">
            <li>① 金額の有効期限（お選びいただく期限）：<b>{jstDate(dl.offerValidUntil)}</b>{j.stage === 'offered' && !expired && `（残り${daysLeft(dl.offerValidUntil, now)}日）`}</li>
            <li>② 出品期限（買取保証の対象期間）：{dl.listingUntil ? <b>{jstDate(dl.listingUntil)}</b> : `出品開始から${o.listingDays}日（1か月での売り切りが目安）`}</li>
            <li>③ 売れなかったとき、買取保証を使うか決める期限：{dl.claimUntil ? <b>{jstDate(dl.claimUntil)}</b> : `出品期限から${o.claimDays}日`}</li>
          </ul>
        </div>
        <details className="text-xs text-slate-600"><summary className="cursor-pointer font-bold">買取保証の条件（保証額が変わる・対象外になる場合）</summary><ul className="mt-1 list-disc space-y-0.5 pl-5">{o.conditions.map((x) => <li key={x}>{x}</li>)}</ul></details>

        {j.stage === 'offered' && !expired && (
          <form action={chooseAction} className="space-y-2">
            <input type="hidden" name="id" value={id} />
            <p className="rounded-lg bg-gold-50 p-3 text-sm text-navy-800"><b>一度、出品にチャレンジしませんか。</b>買取より多く手元に残る見込みがあり、売れなくても買取保証があります。</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <button name="choice" value="challenge" className="btn-gold justify-center py-3">チャレンジする（出品）</button>
              <button name="choice" value="buy_now" className="btn-primary justify-center py-3">今すぐ買取</button>
              <button name="choice" value="consult" className="btn-outline justify-center py-3">相談したい</button>
              <button name="choice" value="decline" className="btn-outline justify-center py-3 text-slate-500">見送る</button>
            </div>
            <p className="text-xs text-slate-400">一度お選びいただくと、変更は担当者へのご相談になります。</p>
          </form>
        )}
        {expired && (
          <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            金額の有効期限が過ぎました。あらためて査定いたしますので、<Link href="/dashboard/appraisal" className="font-bold underline">再査定を依頼する</Link>か、お電話（050-1721-5674）でご連絡ください。
          </div>
        )}
        {j.choice && <p className="text-sm">お選びいただいた内容：<b>{{ challenge: 'チャレンジする（出品）', buy_now: '今すぐ買取', consult: '相談したい', decline: '見送る' }[j.choice]}</b>（{jstDate(j.choice_at!)}）</p>}
      </section>

      {/* 写真 */}
      {['photos', 'terms', 'agreed'].includes(j.stage) && (
        <section className="card space-y-3 p-5">
          <h2 className="font-bold">出品に使う写真</h2>
          {check.missing.length ? (
            <>
              <p className="text-sm">あと <b>{check.missing.length}枚</b> 必要です。お手元のスマホから送るか、LINE・メールで担当者に送っていただければ、こちらで登録します。</p>
              <ul className="grid grid-cols-2 gap-1 text-sm">{check.missing.map((m) => <li key={m}>□ {m}</li>)}</ul>
              <PhotoUpload id={id} labels={check.missing} />
            </>
          ) : <p className="text-sm text-emerald-700">必要な写真がそろいました。{check.pendingReview ? `担当者が確認しています（${check.pendingReview}枚）。` : ''}</p>}
          {j.photos.length > 0 && <p className="text-xs text-slate-500">受け付けた写真：{j.photos.length}枚（うち担当者の代理登録 {j.photos.filter((p) => p.source !== 'customer').length}枚）。公開前に担当者が確認します。</p>}
        </section>
      )}

      {/* 出品条件 */}
      {terms && ['terms', 'agreed', 'listing'].includes(j.stage) && (
        <section className="card space-y-3 p-5">
          <h2 className="font-bold">出品条件（第{terms.version}版）</h2>
          <dl className="divide-y divide-slate-100">
            <Money label="出品価格" value={terms.listPrice} strong />
            {terms.soldCosts.map((x) => <Money key={x.label} label={`費用：${x.label}`} value={x.amount} />)}
            <Money label="売れたときの手元残額（見込み）" note={`今すぐ買取との差額 ${terms.diffVsBuy >= 0 ? '+' : ''}${formatYen(terms.diffVsBuy)}`} value={terms.netIfSold} strong />
            <Money label="買取保証額" note={`出品期限（${terms.listingDays}日）まで売れなかったとき`} value={terms.guaranteePrice} />
          </dl>
          <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-600">{terms.basis.map((b) => <li key={b}>{b}</li>)}</ul>
          <details className="text-xs text-slate-600" open={!!needAgree}><summary className="cursor-pointer font-bold">出品中のお車の扱い</summary><ul className="mt-1 list-disc space-y-0.5 pl-5">{terms.care.map((x) => <li key={x}>{x}</li>)}</ul></details>
          {needAgree ? (
            <form action={agreeAction} className="space-y-2">
              <input type="hidden" name="id" value={id} /><input type="hidden" name="version" value={terms.version} />
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirm" className="mt-1" required /> 出品価格・費用・手元残額（見込み）・買取保証の条件と期限・出品中の扱いを確認しました。</label>
              <button className="btn-primary w-full justify-center py-3">この条件で出品する</button>
              <p className="text-xs text-slate-400">ご同意いただくまで出品しません。ご不明な点は「相談したい」と担当者にお伝えください。</p>
            </form>
          ) : j.agreed_at && <p className="text-sm text-emerald-700">第{j.agreed_version}版の条件にご同意いただきました（{jstDate(j.agreed_at)}）。</p>}
        </section>
      )}

      {/* 出品中 */}
      {j.stage === 'listing' && dl.listingUntil && (
        <section className="card space-y-2 p-5">
          <h2 className="font-bold">出品中</h2>
          <p className="text-sm">出品期限まで残り <b>{Math.max(0, daysLeft(dl.listingUntil, now))}日</b>（{jstDate(dl.listingUntil)}）</p>
          <p className="text-sm text-slate-600">閲覧 {j.stats.views ?? 0}件・お問い合わせ {j.stats.inquiries ?? 0}件・価格の相談 {j.stats.offers ?? 0}件</p>
          <p className="text-sm">次のアクション：{needAgree ? '新しい出品条件のご確認' : '担当者からの進捗のご連絡をお待ちください。買い手との条件は、必ずお客様にご確認してから決めます。'}</p>
          {j.listing_id && <Link href={`/listings/${j.listing_id}`} className="text-sm font-bold text-navy-600 hover:underline">出品ページを見る →</Link>}
          <form action={stopAction} className="pt-2"><input type="hidden" name="id" value={id} /><input type="hidden" name="reason" value="お客様のご都合（マイページから）" /><button className="text-xs text-slate-500 underline">出品をやめる（他で売れた場合など）</button></form>
        </section>
      )}

      {/* 売れなかったとき */}
      {j.stage === 'expired' && (
        <section className="card space-y-3 p-5">
          <h2 className="font-bold">出品期限になりました</h2>
          <p className="text-sm">買取保証額 <b>{formatYen(terms?.guaranteePrice ?? o.guaranteePrice)}</b> で買い取るか、見送るかをお選びください（期限：{dl.claimUntil ? jstDate(dl.claimUntil) : '—'}）。</p>
          <form action={guaranteeAction} className="grid gap-2 sm:grid-cols-2">
            <input type="hidden" name="id" value={id} />
            <button name="use" value="yes" className="btn-primary justify-center py-3">買取保証で買い取ってもらう</button>
            <button name="use" value="no" className="btn-outline justify-center py-3">見送る</button>
          </form>
        </section>
      )}
      {['guarantee', 'closed', 'lapsed', 'sold', 'buy_now', 'declined', 'stopped'].includes(j.stage) && (
        <p className="card p-4 text-sm text-slate-600">{STAGE_LABEL[j.stage]}として記録しています。担当者からのご連絡をお待ちください。</p>
      )}

      {/* 次は買いたい */}
      {['sold', 'guarantee', 'buy_now', 'listing', 'expired', 'closed'].includes(j.stage) && (
        <section id="buy" className="card space-y-3 p-5">
          <h2 className="font-bold">次のお車をお探しですか</h2>
          {j.buy_intent ? (
            <p className="text-sm">ご希望を受け付けました：{[j.buy_intent.maker, j.buy_intent.model].filter(Boolean).join(' ') || '車種の指定なし'}／ご予算 {j.buy_intent.budgetMax ? formatYen(j.buy_intent.budgetMax) : '未定'}／{TIMING_LABEL[j.buy_intent.timing]}。担当者がご案内します。</p>
          ) : (
            <form action={buyIntentAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={id} />
              <label className="text-sm">メーカー<select name="maker" className="input w-full"><option value="">指定なし</option>{MAKERS.map((m) => <option key={m} value={m}>{m}</option>)}</select></label>
              <label className="text-sm">車種<input name="model" className="input w-full" placeholder="例：アクア" /></label>
              <label className="text-sm">ご予算（上限）<YenInput name="budget" placeholder="例：1,500,000" /></label>
              <label className="text-sm">時期<select name="timing" className="input w-full">{Object.entries(TIMING_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="loan" /> ローンが使えるか、事前に確認したい</label>
              <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="notify" /> 条件に合うお車が出たら知らせてほしい（いつでも止められます）</label>
              <textarea name="note" rows={2} className="input w-full sm:col-span-2" placeholder="ご要望（任意）" />
              <button className="btn-primary sm:col-span-2">今度は買いたい（希望を登録）</button>
            </form>
          )}
        </section>
      )}

      <p className="text-xs leading-relaxed text-slate-500">
        画面での操作が難しい場合は、お電話（050-1721-5674・24時間受付／担当直通 080-6318-3532）でも同じお手続きができます。ご家族が代わりにご連絡いただく場合は、車検証の名義の方のご了承をお願いします。
        お知らせは、ご登録のメールと公式LINE（連携済みの方）にお送りします。宣伝のご案内は、別にご同意いただいた方にだけお送りします。
      </p>
    </div>
  );
}
