import { OpsFrame, OPS } from '@/components/OpsMock';
import { EVENTS, CHANNEL_LABEL, plan, DEFAULT_PREFS } from '@/lib/ops/notify';
import { jpDateTime } from '@/lib/ops/sample-date';

export const dynamic = 'force-static';
export const metadata = { title: '通知（マイページ・LINE・メール）（モック）｜BUYMO', robots: { index: false, follow: false } };
const AUD = { customer: 'お客様', business: '事業者', operator: '運営' } as const;
const PRI = { must: '必ず届く', normal: '通常', low: '控えめ' } as const;

export default function NotifyMock() {
  const night = plan({ to: 'C-見本', event: 'docs_missing', ref: 'K-1', at: new Date('2026-12-17T22:30:00+09:00'), prefs: { ...DEFAULT_PREFS, lineLinked: true } });
  const noLine = plan({ to: 'B-見本', event: 'inquiry_received', ref: 'Q-1', at: new Date('2026-12-17T10:00:00+09:00') });
  return (
    <OpsFrame current={`${OPS}/notify`} title="通知（マイページ・LINE・メール）" lead="何を・誰に・どの手段で知らせるか。マイページには必ず載せ、LINEは連携済みの人だけ、メールは確認済みの人だけ。夜間（21時〜9時）は翌朝に回します。外部への送信はしていません（送信予定を作るだけ）。">
      <section className="flex flex-col gap-2">
        <h2 className="h-accent text-lg font-black text-navy-800">通知の一覧（{EVENTS.length}種類）</h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[700px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="p-2.5">通知</th><th className="p-2.5">相手</th><th className="p-2.5">大事さ</th><th className="p-2.5">手段</th><th className="p-2.5">文面</th></tr></thead>
          <tbody>{EVENTS.map((e) => <tr key={e.key} className="border-t border-slate-100"><td className="p-2.5 font-bold text-navy-800">{e.title}</td><td className="p-2.5">{e.audience.map((a) => AUD[a]).join('・')}</td><td className="p-2.5">{PRI[e.priority]}</td><td className="p-2.5">{e.channels.map((c) => CHANNEL_LABEL[c]).join('・')}</td><td className="p-2.5 text-slate-600">{e.body}</td></tr>)}</tbody>
        </table></div>
        <p className="text-xs text-slate-500">「必ず届く」は受け取り設定で止められません。それ以外を止めても、マイページには載ります。通知文に金額は書きません。</p>
      </section>
      <div className="grid gap-3 md:grid-cols-2">
        {[{ t: '夜22:30の「足りない書類」（LINE連携済み）', xs: night }, { t: '「新しい問い合わせ」（LINE未連携）', xs: noLine }].map((b) => (
          <section key={b.t} className="card p-4 text-sm">
            <h3 className="font-black text-navy-800">{b.t}</h3>
            <ul className="mt-1 flex flex-col gap-0.5">{b.xs.map((x) => <li key={x.id}>{CHANNEL_LABEL[x.channel]}：{jpDateTime(x.sendAt)}（送信予定・未送信）</li>)}</ul>
          </section>
        ))}
      </div>
    </OpsFrame>
  );
}
