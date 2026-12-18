import Image from 'next/image';
import { Store, MessagesSquare, Users, PlayCircle } from 'lucide-react';
import { JoinLeadForm } from '@/components/JoinLeadForm';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: '無料オンライン説明会 | BUYMO掲載店・加盟店',
  description: '販売店の方は無料登録・掲載無料。問い合わせが来た分だけの課金と、加盟店への切替の仕組みを無料オンライン説明会でご案内します。',
};

export default function SeminarPage() {
  const points = [
    { icon: Store, t: '登録・掲載は無料', d: '販売店の方は無料登録して在庫を無料掲載できます。固定費は加盟店へ切り替えた時点で初めて発生します。' },
    { icon: MessagesSquare, t: '課金は問い合わせが来た分だけ', d: 'お客様から問い合わせ（チャット）が来た分だけの成果課金です。加盟店は問い合わせ単価が半額になります。' },
    { icon: Users, t: '加盟店の特典', d: '買取案件の配分、研修（加盟店アカデミー）、優先表示。掲載店から始めて、切替は任意です。' },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-8 py-8">
      <section className="text-center">
        <div className="relative mb-5 overflow-hidden rounded-2xl">
          <Image src="/hero-seminar.jpg" alt="" width={1200} height={480} className="h-40 w-full object-cover sm:h-48" priority />
          <div className="absolute inset-0 bg-gradient-to-t from-navy-900/70 to-transparent" />
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-navy-50 px-3 py-1 text-xs font-black text-navy-600">
          <PlayCircle className="h-3.5 w-3.5" /> 無料オンライン説明会
        </span>
        <h1 className="mt-3 text-3xl font-black leading-tight">
          BUYMO掲載店・加盟店の<span className="text-gold-600">始め方を説明します。</span>
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          無料登録→審査→料金表への電子契約同意→掲載店として問い合わせ課金→加盟店切替時点で初めて固定費。
          この流れと、掲載店と加盟店の違いを無料オンライン説明会でお伝えします。
          具体的な金額は、審査が通ったあとにお渡しする資料の中でご案内します。
        </p>
      </section>

      <section className="space-y-3">
        {points.map((s) => (
          <div key={s.t} className="card flex items-start gap-3 p-5">
            <s.icon className="mt-0.5 h-6 w-6 shrink-0 text-gold-600" />
            <div>
              <p className="font-black text-slate-800">{s.t}</p>
              <p className="text-sm text-slate-500">{s.d}</p>
            </div>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <div className="rounded-2xl bg-navy-500 p-6 text-center text-white">
          <p className="text-lg font-black">参加費無料・オンライン・顔出し不要</p>
          <p className="mt-1 text-sm text-white/80">まずは気軽に、全体像だけでも。無理な勧誘はありません。</p>
        </div>
        <h2 className="pt-2 text-center text-xl font-black">説明会・無料登録の相談に申し込む</h2>
        <JoinLeadForm source="seminar" />
      </section>
    </div>
  );
}
