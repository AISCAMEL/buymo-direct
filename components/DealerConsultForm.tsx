import { MessageCircle, Phone, ShieldCheck } from 'lucide-react';
import { startDealerConsult } from '@/app/dealers/actions';
import { PendingSubmitButton } from '@/components/admin/PendingSubmitButton';
import { CONSULT_TOPICS } from '@/lib/dealer-directory';

/** 全国の加盟店ページ：お客様が加盟店に直接相談するフォーム（相談無料・チャットで続く）。 */
export function DealerConsultForm({ dealerId, dealerName, phone, loggedIn }: { dealerId: string; dealerName: string; phone: string | null; loggedIn: boolean }) {
  return (
    <section id="consult" className="scroll-mt-20 rounded-2xl border-2 border-accent-300 bg-white p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-black text-navy-800">
        <MessageCircle className="h-5 w-5 text-accent-600" />{dealerName}に相談する（無料）
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        送ると、お店とのチャットが始まります。やりとりはすべて記録に残ります。電話番号やメールは書かず、チャットでお話しください。
      </p>

      <form action={startDealerConsult} className="mt-4 grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="dealer_id" value={dealerId} />
        <div className="sm:col-span-2">
          <label className="label">ご相談の内容</label>
          <select name="topic" className="input" defaultValue={CONSULT_TOPICS[0]}>
            {CONSULT_TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div><label className="label">メーカー</label><input name="maker" className="input" placeholder="トヨタ" /></div>
        <div><label className="label">車種</label><input name="model" className="input" placeholder="プリウス" /></div>
        <div><label className="label">年式</label><input name="year" type="number" inputMode="numeric" className="input" placeholder="2018" /></div>
        <div><label className="label">走行距離（km）</label><input name="mileage" type="number" inputMode="numeric" className="input" placeholder="60000" /></div>
        <div className="sm:col-span-2"><label className="label">お住まいの地域（市区町村まで）</label><input name="area" className="input" placeholder="いわき市" /></div>
        <div className="sm:col-span-2">
          <label className="label">メッセージ</label>
          <textarea name="message" rows={4} className="input" placeholder="例）来月の車検前に手放したいです。出張査定は土日でお願いできますか？" />
        </div>
        <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-1 text-xs text-slate-500"><ShieldCheck className="h-3.5 w-3.5" />相談・査定は無料です。{!loggedIn && '送るときにログイン（無料登録）が必要です。'}</p>
          <PendingSubmitButton className="btn-accent" pendingText="送信中…">{loggedIn ? 'チャットで相談する' : 'ログインして相談する'}</PendingSubmitButton>
        </div>
      </form>

      {phone && (
        <p className="mt-4 border-t border-slate-100 pt-4 text-sm">
          お電話でもどうぞ：
          <a href={`tel:${phone.replace(/[^0-9+]/g, '')}`} className="ml-1 inline-flex items-center gap-1 font-black text-navy-700 hover:underline">
            <Phone className="h-4 w-4" />{phone}
          </a>
        </p>
      )}
    </section>
  );
}
