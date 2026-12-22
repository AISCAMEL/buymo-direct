'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Mail, MessageCircle, Phone, CheckCircle2, Banknote, Tag, Loader2, Sparkles } from 'lucide-react';
import { submitContact } from './actions';
import { ReceiptNotice } from '@/components/ReceiptNotice';
import { toReceipt, type Receipt } from '@/lib/receipt';
import { OPERATOR } from '@/lib/operator';
import { PHONE_DISPLAY, PHONE_HOURS, PHONE_TEL } from '@/lib/contact';
type Category = 'general' | 'buyback' | 'listing' | 'payment' | 'account' | 'dealer' | 'repair' | 'other';

const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'general', label: '一般的なお問い合わせ' },
  { value: 'buyback', label: '買取・無料査定について' },
  { value: 'listing', label: 'ダイレクト販売・出品について' },
  { value: 'payment', label: '決済・エスクローについて' },
  { value: 'account', label: 'アカウント・ログインについて' },
  { value: 'dealer', label: '加盟店申請について' },
  { value: 'repair', label: '故障・修理について' },
  { value: 'other', label: 'その他' },
];

const FAQ = [
  {
    q: '個人間での車の売買は安全ですか？',
    a: 'BUYMOでは代金をBUYMOが一時お預かりするエスクローをご利用いただけます。車両の受け渡しと名義変更の完了を確認してから売主へ送金するため、詐欺リスクを大幅に低減しています。',
  },
  {
    q: '名義変更はどうすればよいですか？',
    a: '名義変更代行サービスをご利用いただけます。行政書士が書類作成から陸運局手続きまでを代行します。遠隔地のお取引でも対応可能です。',
  },
  {
    q: '手数料はいくらですか？（買取／ダイレクト販売）',
    a: '買取は手数料0円・査定無料・引取り無料です。ダイレクト販売は出品・取引とも手数料0円。安心のエスクロー決済は任意で、ご利用の場合のみ買い手・売り手の双方に同額（税込）のエスクロー手数料がかかります（通常：車両価格100万円まで各19,800円／200万円まで各39,800円／400万円まで各59,800円／それ以上各79,800円）（2027年3月31日まではリリースキャンペーンで半額：各9,900円／19,900円／29,900円／39,900円）。エスクロー利用時は名義変更代行が必須（買い手負担）、車庫証明は原則お客様が取得して本部へ送付（代行は任意）。ローン利用時は別途。加盟店（業販）は別途プランをご確認ください。',
  },
  {
    q: '買取とダイレクト販売の違いは？',
    a: '「買取」はBUYMOが直接買い取り最短で現金化できます（手数料0円）。「ダイレクト販売」は購入者へ直接販売してより高く売る方法で、出品・取引は手数料0円。売れなくてもBUYMOが買い取る「買取保証つき」なので安心です。どちらも写真査定・全国オンライン完結です。',
  },
  {
    q: 'ローンは利用できますか？',
    a: 'BUYMO提携ローンがご利用いただけます。最短即日審査・最長108回払い・金利6.8%〜に対応しています。ダッシュボードからお申し込みください。',
  },
];

export default function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState<Category>('general');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState<Receipt | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // URL の ?topic= からお問い合わせ種別をプリセット（各ページのCTAと連携）
  useEffect(() => {
    try {
      const topic = new URLSearchParams(window.location.search).get('topic');
      const map: Record<string, Category> = {
        omakase: 'listing',
        listing: 'listing',
        sell: 'listing',
        buyback: 'buyback',
        valuation: 'buyback',
        payment: 'payment',
        escrow: 'payment',
        account: 'account',
        dealer: 'dealer',
        repair: 'repair',
      };
      if (topic && map[topic]) setCategory(map[topic]);
      // AIチャットから「担当スタッフにつなぐ」で来たときは、会話の内容を本文に入れておく
      if (new URLSearchParams(window.location.search).get('from') === 'chat') {
        const log = sessionStorage.getItem('buymo_chat_transcript');
        if (log) setMessage(`【AIチャットで解決しなかった内容】\n${log}\n\n【補足があればご記入ください】\n`);
      }
    } catch {
      /* ignore */
    }
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await submitContact({ name, email, category, message });
      if (res.ok) {
        setSubmitted(toReceipt(res));
      } else {
        setError(res.error ?? '送信に失敗しました。時間をおいて再度お試しください。');
      }
    } catch {
      setError('送信に失敗しました。時間をおいて再度お試しください。');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <div>
        <h1 className="text-2xl font-black">お問い合わせ</h1>
        <p className="mt-1 text-sm text-slate-500">
          ご不明な点はお気軽にお問い合わせください。通常2営業日以内にご返信します。
        </p>
      </div>

      {/* クイックアクション（買取・ダイレクト） */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Link
          href="/listings/valuation"
          className="flex items-center gap-3 rounded-2xl border border-gold-200 bg-gold-50 p-4 transition hover:border-gold-400 hover:shadow-sm"
        >
          <div className="rounded-xl bg-gold-500 p-2.5">
            <Banknote className="h-5 w-5 text-[#2E2408]" />
          </div>
          <div>
            <p className="font-black text-slate-800">無料査定を依頼する（買取）</p>
            <p className="text-xs text-slate-500">手数料0円・査定無料・全国オンライン完結</p>
          </div>
        </Link>
        <Link
          href="/sell"
          className="flex items-center gap-3 rounded-2xl border border-accent-200 bg-accent-50 p-4 transition hover:border-accent-400 hover:shadow-sm"
        >
          <div className="rounded-xl bg-accent-500 p-2.5">
            <Tag className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="font-black text-slate-800">出品する（ダイレクト販売）</p>
            <p className="text-xs text-slate-500">買取保証つき・出品無料でより高く売る</p>
          </div>
        </Link>
        <Link
          href="/sell/omakase"
          className="flex items-center gap-3 rounded-2xl border border-navy-200 bg-navy-50 p-4 transition hover:border-navy-400 hover:shadow-sm"
        >
          <div className="rounded-xl bg-navy-600 p-2.5">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="font-black text-slate-800">おまかせ出品を申し込む</p>
            <p className="text-xs text-slate-500">写真と情報を送るだけ。出品はスタッフが代行（ログイン不要）</p>
          </div>
        </Link>
      </div>

      {/* 連絡手段 */}
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { icon: Mail, label: 'メール', value: OPERATOR.email, note: '2営業日以内に返信' },
          { icon: MessageCircle, label: 'チャット', value: 'アプリ内AIチャット', note: '24時間対応（AI）' },
          { icon: Phone, label: '電話（お問い合わせ窓口）', value: PHONE_DISPLAY, note: PHONE_HOURS, href: PHONE_TEL },
        ].map(({ icon: Icon, label, value, note, href }: { icon: typeof Mail; label: string; value: string; note: string; href?: string }) => (
          <div key={label} className="card flex items-start gap-3 p-4">
            <div className="rounded-lg bg-navy-50 p-2">
              <Icon className="h-4 w-4 text-navy-600" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-500">{label}</p>
              {href ? (
                <a href={href} className="font-bold text-navy-700 underline-offset-2 hover:underline">{value}</a>
              ) : (
                <p className="font-bold text-slate-800">{value}</p>
              )}
              <p className="text-xs text-slate-400">{note}</p>
            </div>
          </div>
        ))}
      </div>

      {/* 事業者情報 */}
      <div className="card p-5">
        <h2 className="mb-3 font-black text-navy-800">事業者情報</h2>
        <dl className="divide-y divide-slate-100 text-sm">
          {[
            { k: '運営会社', v: OPERATOR.companyName },
            { k: '代表者', v: OPERATOR.representative },
            { k: '所在地', v: OPERATOR.address },
            { k: '店舗', v: `${OPERATOR.storeName}（所在地と同じ）` },
            { k: '電話番号', v: `${PHONE_DISPLAY}（お問い合わせ窓口・${PHONE_HOURS}）／${OPERATOR.phone}（担当直通）` },
            { k: 'メール', v: OPERATOR.email },
            { k: '古物商許可', v: OPERATOR.antiqueDealerLicense },
            { k: '運営サービス', v: `${OPERATOR.brandName}／${OPERATOR.serviceName}` },
          ].map(({ k, v }) => (
            <div key={k} className="flex flex-wrap gap-x-3 py-2">
              <dt className="w-28 shrink-0 font-bold text-slate-500">{k}</dt>
              <dd className="flex-1 text-slate-700">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-slate-400">
          <Link href="/company" className="text-accent-600 underline">会社概要</Link> ／
          <Link href="/tokushoho" className="text-accent-600 underline">特定商取引法に基づく表記</Link> ／
          <Link href="/privacy" className="text-accent-600 underline">プライバシーポリシー</Link>
        </p>
      </div>

      {/* よくある質問 */}
      <div>
        <h2 className="mb-4 text-lg font-black">よくある質問</h2>
        <div className="space-y-3">
          {FAQ.map(({ q, a }) => (
            <div key={q} className="card p-4">
              <p className="font-bold text-navy-700">Q. {q}</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{a}</p>
            </div>
          ))}
        </div>
      </div>

      {/* お問い合わせフォーム */}
      <div className="card p-6">
        <h2 className="mb-4 font-black">フォームからのお問い合わせ</h2>
        {submitted ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <CheckCircle2 className="h-12 w-12 text-emerald-500" />
            <p className="font-bold">お問い合わせを受け付けました</p>
            <p className="text-sm text-slate-500">担当者が内容を確認し、2営業日以内にご入力のメールアドレスへご返信します。</p>
            <ReceiptNotice receipt={submitted} email={email} status={false} />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-bold text-slate-700">お名前</label>
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  required
                  className="input"
                  placeholder="山田 太郎"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-bold text-slate-700">メールアドレス</label>
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  className="input"
                  placeholder="taro@example.com"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-bold text-slate-700">お問い合わせ種別</label>
              <select
                value={category}
                onChange={e => setCategory(e.target.value as Category)}
                className="input"
              >
                {CATEGORIES.map(c => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-bold text-slate-700">お問い合わせ内容</label>
              <textarea
                value={message}
                onChange={e => setMessage(e.target.value)}
                required
                rows={5}
                className="input"
                placeholder="ご質問・ご要望をできるだけ詳しくご記入ください。"
              />
            </div>
            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700">{error}</p>
            )}
            <button type="submit" disabled={sending} className="btn-accent w-full disabled:opacity-60">
              {sending ? (
                <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />送信中...</span>
              ) : (
                '送信する'
              )}
            </button>
            <p className="text-center text-xs text-slate-400">
              送信いただいた内容は運営に届き、通常2営業日以内にご入力のメールアドレスへご返信します。
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
