import Image from 'next/image';
import { Store, MessagesSquare, Users, PlayCircle } from 'lucide-react';
import { FranchiseCosts } from '@/components/FranchiseCosts';
import { JoinLeadForm } from '@/components/JoinLeadForm';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'FC無料オンライン説明会 | BUYMO加盟店募集',
  description: 'BUYMO FC加盟店の無料オンライン説明会。買取案件の配分・研修・優先表示と、加盟までの流れ、費用（加盟時の合計110万円・税込）をご案内します。未経験の方も、中古車販売等の事業者の方も対象です。',
  alternates: { canonical: '/seminar' },
};

export default function SeminarPage() {
  const points = [
    { icon: Store, t: '加盟までの流れ', d: '無料相談・審査申込→資料送付→審査→電子契約→研修→加盟店として開始。' },
    { icon: MessagesSquare, t: '問い合わせ単価の優遇', d: '在庫掲載の問い合わせ課金は、加盟店は掲載店より優遇されます。' },
    { icon: Users, t: '加盟店の特典', d: '買取案件の配分、研修（加盟店アカデミー）、優先表示。在庫掲載だけの方は掲載店募集ページをご覧ください。' },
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
          BUYMO FC加盟店の<span className="text-gold-600">始め方を説明します。</span>
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          無料相談・審査申込→資料送付→審査→電子契約→研修→加盟店として開始。
          この流れと加盟店の特典を、無料オンライン説明会でお伝えします。
          未経験の方も、中古車販売等の事業者の方も対象です。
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

      <section className="card space-y-3 p-5 sm:p-6">
        <h2 className="text-xl font-black">費用</h2>
        <FranchiseCosts />
      </section>

      <section className="space-y-3">
        <div className="rounded-2xl bg-navy-500 p-6 text-center text-white">
          <p className="text-lg font-black">参加費無料・オンライン・顔出し不要</p>
          <p className="mt-1 text-sm text-white/80">まずは気軽に、全体像だけでも。無理な勧誘はありません。</p>
        </div>
        <h2 className="pt-2 text-center text-xl font-black">FC説明会に申し込む</h2>
        <JoinLeadForm source="fc-seminar" />
      </section>
    </div>
  );
}
