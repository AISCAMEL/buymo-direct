'use client';

import { useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { submitLead } from '@/app/join/actions';

export function JoinLeadForm({ source = 'join' }: { source?: string }) {
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isFranchise = source === 'fc' || source === 'fc-seminar';
  const isDealer = isFranchise || source === 'for-shops' || source === 'recruit' || source === 'seminar';

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const res = await submitLead(new FormData(e.currentTarget));
    setSaving(false);
    if (!res.ok) { setError(res.error ?? '送信に失敗しました'); return; }
    setDone(true);
  }

  if (done) {
    return (
      <div className="card p-8 text-center">
        <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-emerald-500" />
        <p className="text-lg font-black text-emerald-700">お申し込みありがとうございます</p>
        <p className="mt-1 text-sm text-slate-500">
          {isDealer
            ? isFranchise
              ? '受付メールをお送りしました。担当より通常1〜3営業日でご連絡し、資料と、審査に必要な書類をご案内します。'
              : '受付メールをお送りしました。担当より通常1〜3営業日でご連絡し、審査に必要な書類をご案内します。料金表などの金額は、審査が通ったあとの資料でご案内します。'
            : '担当より通常1〜3営業日でご連絡します。'}
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card space-y-4 p-6">
      <input type="hidden" name="source" value={source} />
      <input type="hidden" name="business_type_wish" value={isFranchise ? 'dealer_franchise' : isDealer ? 'dealer_listing' : 'pro'} />
      {/* ハニーポット（ボット対策・人には非表示） */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label>Website<input type="text" name="website2" tabIndex={-1} autoComplete="off" /></label>
      </div>
      {isDealer && (
        <>
          <div>
            <label className="label">{isFranchise ? '会社名・屋号（お持ちの方）' : '会社名・屋号 *'}</label>
            <input name="company" required={!isFranchise} className="input" placeholder="例）株式会社〇〇自動車" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">{isFranchise ? '店舗名（お持ちの方）' : '店舗名'}</label>
              <input name="store_name" className="input" placeholder="例）〇〇店" />
            </div>
            <div>
              <label className="label">エリア（都道府県・市区町村）*</label>
              <input name="area" required className="input" placeholder="例）福島県いわき市" />
            </div>
          </div>
        </>
      )}
      <div>
        <label className="label">お名前 *</label>
        <input name="name" required className="input" placeholder="例）山田 太郎" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">メールアドレス *</label>
          <input name="email" type="email" required className="input" placeholder="you@example.com" />
        </div>
        <div>
          <label className="label">電話番号</label>
          <input name="phone" type="tel" className="input" placeholder="09000000000" />
        </div>
      </div>
      <div>
        <label className="label">ご質問・ご要望</label>
        <textarea name="message" rows={3} className="input" placeholder={isFranchise ? '車の仕事の経験、始めたい時期、気になる点など' : isDealer ? '取り扱い車種・在庫台数・気になる点など' : '取り扱い車種・エリア・気になる点など'} />
      </div>
      <label className="flex items-start gap-2 text-xs leading-relaxed text-slate-600">
        <input type="checkbox" name="privacy_consent" value="1" required className="mt-0.5" />
        <span>
          <a href="/privacy" className="font-bold text-accent-600 underline" target="_blank" rel="noreferrer">プライバシーポリシー</a>
          に同意して申し込みます *
        </span>
      </label>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={saving} className="btn-accent w-full disabled:opacity-50">
        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
        {saving ? '送信中…' : isFranchise ? '無料相談・審査を申し込む' : isDealer ? '無料登録・審査を申し込む' : '無料で申し込む'}
      </button>
      <p className="text-center text-xs text-slate-400">
        {isFranchise ? '相談は無料です。未経験の方も、中古車販売等の事業者の方もお申し込みいただけます。' : isDealer ? '登録・掲載は無料です。金額は審査が通ったあとの資料でご案内します。' : '登録は無料です。'}
      </p>
    </form>
  );
}
