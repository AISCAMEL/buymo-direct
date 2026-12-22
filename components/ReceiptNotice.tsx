'use client';
import Link from 'next/link';
import { PHONE_DISPLAY, PHONE_TEL } from '@/lib/contact';
import { STATUS_LOOKUP_KEY, mailNote, statusLookupSeed, type Receipt } from '@/lib/receipt';

/** 完了画面の共通部分：受付番号・確認メールの案内・進み具合の確認先 */
export function ReceiptNotice({ receipt, email = '', phone = '', memberHref, status = true }: {
  receipt: Receipt;
  email?: string;
  phone?: string;
  /** ログイン中に案内するマイページ（省略時は出さない） */
  memberHref?: string;
  /** 申込状況のページを案内するか（電話番号で照合するため、電話番号を聞かないフォームでは出さない） */
  status?: boolean;
}) {
  const { caseId, mail, member } = receipt;
  const seed = statusLookupSeed(email, phone);
  return (
    <div className="mx-auto mt-4 max-w-md space-y-3 text-left" data-part="receipt">
      {caseId && (
        <p className="rounded-xl bg-navy-50 px-4 py-3 text-center text-navy-800">
          <span className="block text-xs font-bold">受付番号</span>
          <span className="text-2xl font-black tracking-wide" data-part="receipt-no">{caseId}</span>
        </p>
      )}
      <p className="text-sm leading-relaxed text-slate-600" data-mail={mail}>
        {!caseId && mail === 'none' ? '受付は完了しています。担当者からのご連絡をお待ちください。' : mailNote(mail)}
      </p>
      <p className="text-xs text-slate-500">
        お問い合わせ：<a href={PHONE_TEL} className="font-bold text-navy-700 underline">{PHONE_DISPLAY}</a>（24時間受付）・<a href="https://lin.ee/XgqhlBu" target="_blank" rel="noopener" className="font-bold text-navy-700 underline">公式LINE</a>
      </p>
      {member && memberHref ? (
        <Link href={memberHref} className="btn-primary w-full justify-center">進み具合を見る（マイページ）</Link>
      ) : status && phone && (caseId || seed) ? (
        <div>
          <Link
            href={caseId ? `/status?no=${encodeURIComponent(caseId)}` : '/status'}
            className="btn-primary w-full justify-center"
            onClick={() => { if (seed) { try { sessionStorage.setItem(STATUS_LOOKUP_KEY, JSON.stringify(seed)); } catch { /* 保存できなくても、入力すれば確認できる */ } } }}
          >
            申込状況を見る
          </Link>
          <p className="mt-1 text-center text-xs text-slate-500">会員登録・ログインは不要です。</p>
        </div>
      ) : null}
    </div>
  );
}
