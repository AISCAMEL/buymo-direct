'use client';
// 買取査定・おまかせ出品の申込フォーム。
// mode="sandbox"：社内テスト（ブラウザ内に保存。送信・本番保存なし）／mode="live"：本番の受付（おまかせ出品だけ）
import { useState } from 'react';
import Link from 'next/link';
import { APPLICATION_KIND_LABEL, type ApplicationKind } from '@/lib/ops-core/types';
import { ReceiptNotice } from '@/components/ReceiptNotice';
import { formatReceiptNumber, toReceipt, type Receipt } from '@/lib/receipt';
import { sandboxCaller } from './caller';

const PREFS = ['北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県', '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県', '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県', '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県', '鳥取県', '島根県', '岡山県', '広島県', '山口県', '徳島県', '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県'];
const TIMINGS = ['すぐにでも', '1か月以内', '3か月以内', '半年以内', '未定・相談したい'];
const input = 'w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-base';

/** ログイン中の会員（申込はこのアカウントに紐付く） */
export type ApplyMember = { label: string; name: string; email: string; phone: string; prefecture: string };

export function ApplyForm({ kind, mode, member }: { kind: ApplicationKind; mode: 'sandbox' | 'live'; member?: ApplyMember | null }) {
  const [f, setF] = useState<Record<string, string>>({ timing: '', ...(member ? { name: member.name, email: member.email, phone: member.phone, prefecture: member.prefecture } : {}) });
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [done, setDone] = useState<{ no: number | null; preview?: boolean; receipt?: Receipt; linked?: boolean } | null>(null);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const omakase = kind === 'omakase';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErrors([]);
    try {
      if (mode === 'sandbox') {
        if (!agree) { setErrors(['個人情報の取り扱いに同意してください']); return; }
        const r = (await sandboxCaller()('apply', { ...f, kind, year: f.year ? Number(f.year) : undefined, mileage_km: f.mileage_km ? Number(f.mileage_km) : undefined })) as { ok: boolean; errors?: string[]; app?: { no: number } };
        if (!r.ok) setErrors(r.errors ?? ['入力を確認してください']); else setDone({ no: r.app?.no ?? null });
      } else {
        const res = await fetch('/api/omakase', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...f, agree }) });
        const j = (await res.json().catch(() => ({}))) as { ok?: boolean; errors?: string[]; no?: number | null; preview?: boolean; caseId?: string | null; mail?: string; linked?: boolean };
        if (!j.ok) setErrors(j.errors ?? ['送信できませんでした。時間をおいてもう一度お試しください。']); else setDone({ no: j.no ?? null, preview: j.preview, receipt: j.preview ? undefined : toReceipt(j), linked: j.linked });
      }
    } catch { setErrors(['送信できませんでした。時間をおいてもう一度お試しください。']); }
    finally { setBusy(false); }
  };

  if (done) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900" role="status">
        <p className="text-lg font-bold">お申込みを受け付けました</p>
        {done.preview ? <p className="mt-2 text-sm">確認用の環境のため、この申込は保存・送信していません。</p> : (
          <p className="mt-2 text-sm">{!done.receipt && done.no ? `受付番号：${formatReceiptNumber(`OM-${done.no}`)}。` : ''}担当者から改めてご連絡します。お急ぎの場合はお電話（050-1721-5674）または公式LINEへどうぞ。</p>
        )}
        {done.receipt ? <ReceiptNotice receipt={done.receipt} email={f.email} phone={f.phone} /> : null}
        {mode === 'live' && !done.preview ? (
          <p className="mt-3 text-sm">{done.linked
            ? <Link href="/dashboard/omakase" className="font-semibold underline">マイページで進み具合を見る</Link>
            : f.email ? <>同じメールアドレスで<Link href="/login?redirect=/dashboard/omakase" className="font-semibold underline">会員登録・ログイン</Link>すると、マイページで進み具合を確認できます。</> : <>進み具合は、担当者へお問い合わせください。</>}</p>
        ) : null}
        {mode === 'sandbox' ? <p className="mt-3 text-sm"><Link href="/sandbox" className="font-semibold underline">運営画面（テスト）で確認する</Link></p> : (
          <p className="mt-3 text-sm"><a href="https://lin.ee/XgqhlBu" className="font-semibold underline" rel="noopener">公式LINEを開く</a></p>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {mode === 'sandbox' ? <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">テストモードの申込です。入力した内容はこのブラウザの中だけに保存し、メールなどは送りません。</p> : null}
      {mode === 'live' ? (
        <p className="break-words rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900" data-part="apply-account">{member
          ? <>ログイン中：<b>{member.label}</b>　この申込はアカウントに紐付き、マイページで進み具合を確認できます。</>
          : <><Link href="/login?redirect=/sell/omakase/apply" className="font-semibold underline">ログイン</Link>して申し込むと、マイページで進み具合を確認できます。ログインせずに申し込み、あとから同じメールアドレスで会員登録しても確認できます。</>}</p>
      ) : null}
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-base font-bold">お客様の情報</legend>
        <label className="grid gap-1 text-sm sm:col-span-2"><span className="font-semibold">お名前<span className="ml-1 text-red-600">必須</span></span><input className={input} autoComplete="name" value={f.name ?? ''} onChange={set('name')} required /></label>
        <label className="grid gap-1 text-sm"><span className="font-semibold">電話番号</span><input className={input} type="tel" autoComplete="tel" inputMode="tel" value={f.phone ?? ''} onChange={set('phone')} /></label>
        <label className="grid gap-1 text-sm"><span className="font-semibold">メールアドレス</span><input className={input} type="email" autoComplete="email" value={f.email ?? ''} onChange={set('email')} /></label>
        <p className="text-xs text-slate-500 sm:col-span-2">電話番号かメールアドレスのどちらかは必ず入力してください。</p>
        <label className="grid gap-1 text-sm"><span className="font-semibold">お住まいの都道府県</span>
          <select className={input} value={f.prefecture ?? ''} onChange={set('prefecture')}><option value="">選んでください</option>{PREFS.map((p) => <option key={p}>{p}</option>)}</select></label>
      </fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-base font-bold">お車の情報</legend>
        <label className="grid gap-1 text-sm"><span className="font-semibold">メーカー<span className="ml-1 text-red-600">必須</span></span><input className={input} placeholder="例：トヨタ" value={f.maker ?? ''} onChange={set('maker')} /></label>
        <label className="grid gap-1 text-sm"><span className="font-semibold">車種<span className="ml-1 text-red-600">必須</span></span><input className={input} placeholder="例：アクア" value={f.model ?? ''} onChange={set('model')} /></label>
        <label className="grid gap-1 text-sm"><span className="font-semibold">年式（西暦）</span><input className={input} inputMode="numeric" placeholder="例：2018" value={f.year ?? ''} onChange={set('year')} /></label>
        <label className="grid gap-1 text-sm"><span className="font-semibold">走行距離（km）</span><input className={input} inputMode="numeric" placeholder="例：62000" value={f.mileage_km ?? ''} onChange={set('mileage_km')} /></label>
        <label className="grid gap-1 text-sm sm:col-span-2"><span className="font-semibold">車の状態・気になる点</span><textarea className={input} rows={3} value={f.note ?? ''} onChange={set('note')} /></label>
      </fieldset>
      {omakase ? (
        <fieldset className="grid gap-3">
          <legend className="mb-2 text-base font-bold">おまかせ出品のご希望</legend>
          <label className="grid gap-1 text-sm"><span className="font-semibold">売りたい時期<span className="ml-1 text-red-600">必須</span></span>
            <select className={input} value={f.timing} onChange={set('timing')}><option value="">選んでください</option>{TIMINGS.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label className="grid gap-1 text-sm"><span className="font-semibold">ご希望・ご相談</span><textarea className={input} rows={3} placeholder="例：店頭で見てもらってから決めたい" value={f.wish ?? ''} onChange={set('wish')} /></label>
          <p className="text-xs text-slate-500">お車の写真は、担当者からのご連絡のあとにお送りいただけます。</p>
        </fieldset>
      ) : null}
      <div className="hidden" aria-hidden="true"><label>ウェブサイト<input tabIndex={-1} autoComplete="off" value={f.website ?? ''} onChange={set('website')} /></label></div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span><Link href="/privacy" className="underline">個人情報の取り扱い</Link>に同意して申し込みます</span></label>
      {errors.length ? <ul className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{errors.map((x) => <li key={x}>{x}</li>)}</ul> : null}
      <button className="w-full rounded-xl bg-navy-700 px-5 py-3 text-base font-bold text-white hover:bg-navy-800 disabled:opacity-50 sm:w-auto" disabled={busy}>{busy ? '送信中…' : `${APPLICATION_KIND_LABEL[kind]}を申し込む`}</button>
    </form>
  );
}
