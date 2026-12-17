import Link from 'next/link';
import { CalendarClock, CheckCircle2, Circle, FileText, MessageCircle, Phone, Star, Truck, Wallet } from 'lucide-react';
import { OpsFrame, OPS } from '@/components/OpsMock';
import { DOC_LABEL, SAMPLE_CASES, TITLE_LABEL, formatSchedule, nextActions, timeline } from '@/lib/ops/case-view';
import { REVIEW_MESSAGES, googleReviewUrl } from '@/lib/ops/reviews';
import { LINE_URL, PHONE_DISPLAY, PHONE_TEL } from '@/lib/contact';

export const metadata = { title: 'マイページ（強化案）｜BUYMO（法務確認前）', robots: { index: false, follow: false } };

const TONE = { todo: 'border-mustard-500 bg-mustard-50', wait: 'border-slate-200 bg-white', done: 'border-leaf-500 bg-leaf-50', alert: 'border-coral-500 bg-coral-50' } as const;
const DOC_TONE = { missing: 'text-coral-700', ng: 'text-coral-700', received: 'text-slate-600', checking: 'text-slate-600', ok: 'text-leaf-700' } as const;
const CASES = [{ k: 'docs', t: '書類を集めている' }, { k: 'title', t: '名義変更が遅れている' }, { k: 'paid', t: '入金・完了' }];

export default async function MypageMock({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const ck = (await searchParams).c ?? 'docs';
  const c = SAMPLE_CASES[ck] ?? SAMPLE_CASES.docs;
  const actions = nextActions(c);
  const tl = timeline(c);
  const google = googleReviewUrl(null); // 本店のプレイスIDが未設定
  return (
    <OpsFrame current={`${OPS}/mypage`} title="マイページ（お客様の画面）" lead="お客様が「いま何が起きていて、次に何をすればよいか」をいつでも見られる形の見本です。下のボタンで見本の案件を切り替えられます。">
      <nav aria-label="見本の案件" className="flex flex-wrap gap-2">{CASES.map((x) => <Link key={x.k} href={`${OPS}/mypage?c=${x.k}`} aria-current={x.k === ck ? 'page' : undefined} className={`rounded-full border px-3 py-1.5 text-sm font-bold ${x.k === ck ? 'border-mustard-500 bg-mustard-50 text-mustard-ink' : 'border-slate-300 bg-white'}`}>{x.t}</Link>)}</nav>

      <section className="card card-accent flex flex-col gap-1 p-5" data-case={c.id}>
        <p className="text-xs font-bold text-slate-500">受付番号 {c.id}（サンプル）</p>
        <h2 className="text-xl font-black text-navy-800">{c.vehicle}</h2>
        <p className="text-sm text-slate-600">BUYMO買取</p>
      </section>

      <section className="flex flex-col gap-2" aria-label="次にやること" data-next>
        <h2 className="h-accent text-lg font-black text-navy-800">次にやること・お知らせ</h2>
        <ul className="flex flex-col gap-2">{actions.map((a) => <li key={a.label} className={`rounded-xl border-l-4 border p-3 text-sm font-bold text-navy-800 ${TONE[a.tone]}`}>{a.label}</li>)}</ul>
      </section>

      <section className="flex flex-col gap-2" aria-label="進み具合">
        <h2 className="h-accent text-lg font-black text-navy-800">進み具合</h2>
        <ol className="grid gap-1.5 sm:grid-cols-3">{tl.map((s) => (
          <li key={s.key} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${s.state === 'current' ? 'bg-mustard-50 font-black text-mustard-ink' : s.state === 'done' ? 'text-leaf-700' : 'text-slate-400'}`}>
            {s.state === 'done' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <Circle className="h-4 w-4 shrink-0" />}{s.label}{s.state === 'current' && '（いまここ）'}
          </li>))}
        </ol>
      </section>

      <div className="grid gap-3 md:grid-cols-2">
        <section className="card flex flex-col gap-2 p-4 text-sm">
          <h3 className="flex items-center gap-1.5 font-black text-navy-800"><CalendarClock className="h-4 w-4" />予定</h3>
          <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-slate-400" />{c.callAt ? `${c.callFrom}からお電話：${formatSchedule(c.callAt)}` : 'お電話の予定はありません'}</p>
          <p className="flex items-center gap-2"><Truck className="h-4 w-4 text-slate-400" />{c.pickupAt ? `引取：${formatSchedule(c.pickupAt)}（前日に陸送業者から電話）` : '引取の予定はありません'}</p>
          <p className="text-xs text-slate-500">日時の変更はチャットか電話でご連絡ください。</p>
        </section>
        <section className="card flex flex-col gap-2 p-4 text-sm">
          <h3 className="flex items-center gap-1.5 font-black text-navy-800"><FileText className="h-4 w-4" />書類</h3>
          <ul className="flex flex-col gap-1">{c.docs.map((d) => <li key={d.key} className="flex flex-wrap justify-between gap-2"><span>{d.label}</span><span className={`font-bold ${DOC_TONE[d.state]}`}>{DOC_LABEL[d.state]}</span>{d.note && <span className="w-full text-xs text-slate-500">{d.note}</span>}</li>)}</ul>
          <button type="button" disabled className="btn-mustard mt-1 w-fit text-sm opacity-60">書類を撮影して送る（モック）</button>
        </section>
        <section className="card flex flex-col gap-2 p-4 text-sm">
          <h3 className="font-black text-navy-800">名義変更</h3>
          <p className={`font-bold ${c.title.state === 'delayed' ? 'text-coral-700' : 'text-navy-800'}`}>{TITLE_LABEL[c.title.state]}</p>
          {c.title.reason && <p>{c.title.reason}{c.title.eta && `（見込み ${c.title.eta}）`}</p>}
          <p className="text-xs text-slate-500">完了した日に、新しい車検証の写しをお送りします。</p>
        </section>
        <section className="card cta-strong flex flex-col gap-2 p-4 text-sm">
          <h3 className="flex items-center gap-1.5 font-black text-navy-800"><Wallet className="h-4 w-4" />お支払い</h3>
          <p>{c.payment.paidAt ? `お振込みしました（${c.payment.paidAt}）` : c.payment.scheduledAt ? `お振込み予定日：${c.payment.scheduledAt}` : 'お振込みは名義変更の確認後になります'}</p>
          {c.payment.receiptReady && <button type="button" disabled className="btn-outline w-fit text-sm opacity-60">振込控え（PDF）</button>}
          <details className="text-xs text-slate-600"><summary className="cursor-pointer font-bold">お支払いが名義変更の後になる理由</summary><p className="mt-1">名義変更が終わると、自動車税や事故の責任がお客様に及ばないことを確かめられます。そのうえで、お約束した金額をお振込みします。お急ぎの場合は、手付金（一部の先払い）もご相談ください。</p></details>
        </section>
      </div>

      <section className="card flex flex-col gap-2 p-4 text-sm" aria-label="担当者からの連絡">
        <h3 className="flex items-center gap-1.5 font-black text-navy-800"><MessageCircle className="h-4 w-4" />担当者からの連絡</h3>
        <ul className="flex flex-col gap-2">{c.messages.map((m) => <li key={m.at} className={`rounded-lg p-2 ${m.unread ? 'bg-mustard-50' : 'bg-slate-50'}`}><p className="text-xs text-slate-500">{m.at}・{m.from}{m.unread && '・未読'}</p><p>{m.body}</p></li>)}</ul>
        <div className="flex flex-wrap gap-2">
          <span className="btn-primary pointer-events-none text-sm opacity-80">チャットで返信（モック）</span>
          <a href={LINE_URL} className="btn-mustard text-sm">LINEで相談</a>
          <a href={PHONE_TEL} className="btn-outline text-sm">電話 {PHONE_DISPLAY}</a>
        </div>
      </section>

      {c.stage === 'closed' && (
        <section className="card card-accent flex flex-col gap-3 p-4 text-sm" data-review>
          <h3 className="flex items-center gap-1.5 font-black text-navy-800"><Star className="h-4 w-4" />{REVIEW_MESSAGES.kaitori.title}</h3>
          <p className="text-slate-700">{REVIEW_MESSAGES.kaitori.body}</p>
          <div className="flex gap-1" aria-label="星（見本）">{[1, 2, 3, 4, 5].map((n) => <Star key={n} className="h-6 w-6 text-slate-300" />)}</div>
          <textarea className="input min-h-24" disabled placeholder="感想（10〜1000文字・モック）" />
          <div className="flex flex-wrap gap-2">
            <span className="btn-primary pointer-events-none text-sm opacity-80">BUYMOに口コミを送る（モック）</span>
            {google ? <a href={google} className="btn-mustard text-sm">Googleにも書く</a> : <span className="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-500">Googleの口コミボタン：本店のプレイスIDの設定待ち</span>}
          </div>
          <p className="text-xs text-slate-500">口コミは任意です。特典はありません。星の数に関係なく掲載します（規約違反を除く）。</p>
        </section>
      )}
    </OpsFrame>
  );
}
