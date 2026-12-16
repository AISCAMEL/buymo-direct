import Link from 'next/link';
import { ArrowLeft, Lock } from 'lucide-react';
import { MockNotice } from '@/components/MockNotice';

// BUYMO Direct 掲載店の申込フォーム（第1段階：見た目だけのモック）。
// 送信先（server action / API）は付けていない。ボタンは押せない。実申込データは作らない。
export const dynamic = 'force-static';
export const metadata = {
  title: '掲載のお申し込み｜BUYMO Direct 掲載店',
  robots: { index: false, follow: false },
};

function Field({ label, name, type = 'text', placeholder, required, hint }: { label: string; name: string; type?: string; placeholder?: string; required?: boolean; hint?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={`fs-${name}`} className="label">
        {label}{required && <span className="ml-1 text-xs font-bold text-coral-500">必須</span>}
      </label>
      <input id={`fs-${name}`} name={name} type={type} placeholder={placeholder} className="input" disabled />
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export default function ForShopsApplyPage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <MockNotice>入力欄とボタンは見た目の確認用で、入力・送信はできません。</MockNotice>

      <div>
        <Link href="/for-shops" className="inline-flex items-center gap-1 text-sm font-bold text-navy-600 hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden />掲載店募集に戻る
        </Link>
        <p className="mt-4 text-xs font-black tracking-widest text-accent-600">BUYMO Direct 掲載店</p>
        <h1 className="mt-1 text-2xl font-black text-navy-800 sm:text-3xl">掲載のお申し込み</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          中古車の販売店・買取店の方が対象です。お申し込みのあと、BUYMOの担当者が内容を確認し、費用の単価と条件をご案内します。
        </p>
      </div>

      <form className="card flex flex-col gap-6 p-5 sm:p-6" aria-describedby="fs-mock-note">
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-1 text-base font-black text-navy-800">お店の情報</legend>
          <Field label="店舗名・屋号" name="shop_name" placeholder="例：〇〇モータース" required />
          <div className="flex flex-col gap-1">
            <span className="label">事業者の区分<span className="ml-1 text-xs font-bold text-coral-500">必須</span></span>
            <div className="flex flex-wrap gap-2">
              {['法人', '個人事業主'].map((v) => (
                <label key={v} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-500">
                  <input type="radio" name="business_type" disabled />{v}
                </label>
              ))}
            </div>
          </div>
          <Field label="会社名（法人の場合）" name="company" />
          <Field label="所在地" name="address" placeholder="都道府県・市区町村から" required />
          <div className="flex flex-col gap-1">
            <span className="label">主な業態<span className="ml-1 text-xs font-bold text-coral-500">必須</span></span>
            <div className="flex flex-wrap gap-2">
              {['販売', '買取', '販売と買取'].map((v) => (
                <label key={v} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-500">
                  <input type="radio" name="kind" disabled />{v}
                </label>
              ))}
            </div>
          </div>
          <Field label="掲載したい在庫のおおよその台数" name="stock" type="number" placeholder="例：20" />
        </fieldset>

        <fieldset className="flex flex-col gap-4">
          <legend className="mb-1 text-base font-black text-navy-800">事業者の確認</legend>
          <Field label="古物商許可番号" name="antique_license" placeholder="例：第000000000000号" required hint="審査で確認します。" />
          <Field label="インボイス登録番号（お持ちの場合）" name="invoice" placeholder="T から始まる13桁" />
        </fieldset>

        <fieldset className="flex flex-col gap-4">
          <legend className="mb-1 text-base font-black text-navy-800">ご担当者</legend>
          <Field label="お名前" name="contact_name" required />
          <Field label="電話番号" name="phone" type="tel" required />
          <Field label="メールアドレス" name="email" type="email" required />
        </fieldset>

        <div className="flex flex-col gap-2 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
          <label className="inline-flex items-start gap-2"><input type="checkbox" disabled className="mt-1" />掲載は無料で、お客様からの問い合わせごとに費用がかかる（成果課金）ことを確認しました。</label>
          <label className="inline-flex items-start gap-2"><input type="checkbox" disabled className="mt-1" />利用規約・プライバシーポリシーに同意します。</label>
        </div>

        <div className="flex flex-col gap-2">
          <button type="button" disabled aria-disabled className="btn w-full cursor-not-allowed bg-slate-300 py-4 text-base font-black text-slate-600">
            <Lock className="h-4 w-4" aria-hidden />申し込む（モックのため送信できません）
          </button>
          <p id="fs-mock-note" className="text-center text-xs text-slate-500">本番では、送信後に担当者から審査のご連絡をします。</p>
        </div>
      </form>
    </div>
  );
}
