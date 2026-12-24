import Link from 'next/link';
import type { Metadata } from 'next';
import { HelpCircle, ArrowRight } from 'lucide-react';
import { SITE_BASE } from '@/lib/seo';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { FaqHelpful } from '@/components/FaqHelpful';
import { FaqChatButton } from '@/components/FaqChatButton';
import { PRICING_DEFAULTS } from '@/lib/pricing-config';
import { escrowFeeRuleLabel } from '@/lib/escrow-fee';
import { titleServiceFee } from '@/lib/title-service';
import { formatYen } from '@/lib/format';

// 静的ページのため金額は既定の料金設定（lib/pricing-config.ts）から組み立てる。
const P = PRICING_DEFAULTS;

export const revalidate = 300; // 手数料・キャンペーン表示を日付で切り替えるため静的固定にしない

const BASE = SITE_BASE;

export const metadata: Metadata = {
  title: 'よくある質問（FAQ）｜BUYMO ダイレクト',
  description: '中古車の個人間売買・ダイレクト販売に関するよくある質問。手数料、買取保証、エスクロー決済、名義変更、必要書類、安全性についてBUYMOがお答えします。',
  alternates: { canonical: `${BASE}/questions` },
};

type QA = { q: string; a: string };
type Group = { category: string; items: QA[] };

const FAQ: Group[] = [
  {
    category: 'サービス・手数料',
    items: [
      { q: 'BUYMO ダイレクトとは何ですか？', a: '個人間・販売店とのダイレクト（直接）売買ができる中古車プラットフォームです。買取保証つきで、売れなくてもBUYMOが買い取るので安心してご利用いただけます。' },
      { q: '手数料はかかりますか？', a: '出品・掲載は無料です。取引にかかる費用は内容により異なりますので、各サービスのご案内をご確認ください。査定・引取りは無料です。' },
      { q: '利用に登録は必要ですか？', a: '車を探すだけなら登録なしで閲覧できます。お気に入り保存・出品・メッセージのやり取りには無料の会員登録が必要です。' },
    ],
  },
  {
    category: '買う方',
    items: [
      { q: '気になる車が見つかったら？', a: '車両ページから出品者へメッセージで質問・交渉できます。価格交渉はオファー機能もご利用いただけます。' },
      { q: '相場より安いか分かりますか？', a: '車両一覧の「相場サマリ」や詳細ページの価格評価バッジで、同条件の相場に対して安いかどうかを確認できます。' },
      { q: 'ローンは使えますか？', a: 'ご利用いただけます。車両詳細ページのローンシミュレーションで月々の目安を試算し、そのまま仮審査を申し込めます。' },
      { q: '現車確認はできますか？', a: '出品者とメッセージで日程を調整して現車確認が可能です。遠方の場合は追加写真の依頼もできます。' },
    ],
  },
  {
    category: '売る方',
    items: [
      { q: 'どうやって出品しますか？', a: '写真と年式・走行距離などを入力するだけ。かんたん出品ウィザードやAIによる説明文作成も使えます。写真の撮り方ガイドもご用意しています。' },
      { q: '売れなかったらどうなりますか？', a: '買取保証つきなので、売れなくてもBUYMOが買い取ります。すぐ現金化したい方は買取もご利用いただけます。' },
      { q: '適正な価格が分かりません。', a: '出品フォームの価格ガイドで、同条件（メーカー・車種・年式）の掲載相場（中央値・価格帯）を確認しながら値付けできます。無料査定もご利用ください。' },
      { q: '出品中も車に乗れますか？', a: '乗ったままご出品いただけます。売買が成立するまで通常どおりご利用いただけます。' },
    ],
  },
  {
    category: '支払い・安全性',
    items: [
      { q: '代金の受け渡しは安全ですか？', a: 'エスクロー（第三者預託）決済に対応しています。買主の入金を第三者が保全し、車両の受け渡し（買主の受け取り確認）と名義変更の両方の完了を確認してから売主へ送金されるため、持ち逃げ・未払いのリスクを抑えられます。どちらか一方だけでは送金しません。' },
      { q: '個人間取引が不安です。', a: '本人確認（KYC）、エスクロー決済、取引メッセージの記録、名義変更代行など、安心して取引できる仕組みを用意しています。' },
      { q: 'エスクロー決済の手数料はいくらですか？', a: `エスクロー決済をご希望・ご選択いただいた取引にのみかかり、買い手・売り手の双方から同額（税込）をいただきます：${escrowFeeRuleLabel()}。100万円・200万円・400万円ちょうどは下の区分です。売り手の分は売主への送金額から差し引きます。エスクローを使わない取引は0円です。` },
      { q: 'エスクローを使うと、BUYMOが全部の手続きをしてくれますか？', a: `いいえ、すべてではありません。BUYMOが行うのは、代金のお預かりと送金、名義変更代行（エスクロー利用時は必須・買い手負担）です。車庫証明（自動車保管場所証明書）は原則お客様ご自身で警察署にて取得し、本部へ送付してください。取得できない方だけ車庫証明の取得代行（任意・${formatYen(P.garageProofFee)}）を追加できます。名義変更に必要な書類のご用意・ご返送、任意保険の手配もお客様に行っていただきます。` },
    ],
  },
  {
    category: '受け取り後のトラブル・名義変更',
    items: [
      { q: '受け取った車が、掲載内容や説明と違っていたらどうすればいいですか？', a: '受け取り確認をせずに、違う箇所の写真を撮って速やかに運営へご連絡ください（エスクロー決済の場合）。運営が買い手・売り手の双方から事情を聞き、掲載内容・写真・チャットのやり取りなどの記録をもとに事実を確認し、あいだに入って調整します。確認が終わるまでは売り手への送金を保留できます。調整の結果として、状態の是正・修理対応・代金の調整・取引の取りやめや返金などを協議する場合がありますが、特定の結果を一律にお約束するものではありません。' },
      { q: '受け取り確認の前に、何を確認すればいいですか？', a: '実車と掲載写真・説明を照合し、傷・へこみ・内装、装備・付属品、走行距離、エンジン始動時の警告灯、鍵（スペアキーを含む）、名義変更に必要な書類を確認してください。受け取り確認は、原則として「説明どおりの車両を受け取った」ことの確認です。気になる点がある場合は、受け取り確認の前に写真を撮って運営へご連絡ください。' },
      { q: '受け取り確認をした後に故障したら、どうなりますか？', a: '受け取り確認を行い、売り手への送金が完了した後に生じた不具合・故障・消耗・経年劣化などは、原則として買い手のご負担となります。中古車の性質上、受け取り後の故障に備えたい場合は故障保証もご検討ください。' },
      { q: '売り手が隠していた不具合や修復歴が、後から分かった場合は？', a: '売り手が知りながら隠していた不具合・事故歴・修復歴や、走行距離などに関する虚偽の説明・重要な事実の不告知が確認できた場合は、売り手の責任となります。根拠となる記録（写真・整備工場の所見・やり取りなど）を添えて運営へご連絡ください。運営が双方の協議を支援します。送金前に分かった場合は、確認の間、送金を保留できる場合があります。なお、送金後は運営が代金を預かっていないため、運営からの返金をお約束するものではありません。' },
      { q: '売り手として、後のトラブルを防ぐにはどうすればいいですか？', a: '傷・へこみ・内装・タイヤ・警告灯・走行距離・付属品などを、写真と説明で正確に記録して掲載してください。修復歴や不具合がある場合は、その内容も説明に書いてください。事実確認は掲載内容・写真・やり取りの記録をもとに行うため、正確な記録が売り手ご自身を守ることにもつながります。' },
      { q: '名義変更が終わらない・書類に不備がある場合はどうなりますか？', a: 'エスクロー決済の取引では、名義変更（移転登録）は運営が対応し、完了まで確認・ご案内します。必要書類の不足や記載不備がある場合は、売り手・買い手に再提出やご協力をお願いします。受け取り確認が済んでいても、名義変更が完了するまでは売り手へ送金しません。' },
      { q: '直接取引0円でも、運営が代金を預かってくれますか？', a: 'いいえ。直接取引0円（エスクローを使わない取引）では、運営は代金を預かりません。そのため、代金の預かり・送金保留・預かり金を原資とする返金調整など、エスクローを前提とした保護は適用されません。代金の支払い・受け取りや受け渡し後のトラブルは、原則として当事者間で解決していただきます。代金を保全したい場合は、エスクロー決済のご利用をご検討ください。' },
    ],
  },
  {
    category: '名義変更・書類',
    items: [
      { q: '名義変更は自分でやるのですか？', a: `エスクロー決済をご利用の取引では、名義変更代行が必須です（買い手負担・外せません）。普通車は遠方前提の遠隔（出張封印・行政書士込み）${formatYen(titleServiceFee('remote', P))}が標準、近隣で出張封印が不要な場合は${formatYen(titleServiceFee('standard', P))}、軽自動車は${formatYen(titleServiceFee('kei', P))}です。エスクローを使わない取引ではご自身での手続きも可能で、代行は任意です。いずれも必要書類のご用意・ご返送はお客様に行っていただきます。` },
      { q: '車庫証明は取ってもらえますか？', a: `車庫証明は原則お客様ご自身で取得し、BUYMO本部へ送付していただきます。ご自身で取得できない方だけ、車庫証明の取得代行（任意・${formatYen(P.garageProofFee)}）をお申し込みいただけます。名義変更代行の料金には車庫証明の取得は含まれません。` },
      { q: '必要な書類が分かりません。', a: '必要書類案内ページで、売る方・買う方／普通車・軽ごとに必要書類をご案内しています。委任状・譲渡証明書などの様式もダウンロードできます。' },
    ],
  },
  {
    category: '故障保証',
    items: [
      { q: '故障保証はどんな保証ですか？', a: '購入後の予期せぬ故障に備える保証です。国産車・輸入車それぞれの料金表に基づき、年式・走行距離・排気量（輸入車はクラス）から自動で料金を算出します。保証内容はお申し込み画面のPDFでご確認いただけます。' },
      { q: '故障保証をつけるには何が必要ですか？', a: 'ディーラーまたは認定工場での12ヶ月点検／24ヶ月点検（法定点検）の点検記録簿が必要です。あらかじめご用意ください。' },
      { q: '故障保証はどういう流れで利用できますか？', a: 'お車の名義変更後に、お客様ご自身で点検（12ヶ月／24ヶ月点検）を受けていただき、その点検記録簿をもとに保証をご登録いただく流れとなります。' },
      { q: '保証対象外の車はありますか？', a: '国産車は初度登録から13年超または走行13万km超、輸入車は10年超または8.1万km超が対象外です。電気自動車（EV）は対象外となります。' },
    ],
  },
];

export default function QuestionsPage() {
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.flatMap((g) =>
      g.items.map((it) => ({
        '@type': 'Question',
        name: it.q,
        acceptedAnswer: { '@type': 'Answer', text: it.a },
      })),
    ),
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8 py-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />

      <Breadcrumbs
        items={[
          { name: 'ホーム', url: `${BASE}/` },
          { name: 'よくある質問', url: `${BASE}/questions` },
        ]}
      />

      <div>
        <p className="flex items-center gap-1 text-xs font-black uppercase tracking-widest text-teal-600">
          <HelpCircle className="h-4 w-4" />faq
        </p>
        <h1 className="mt-1 text-3xl font-black">よくある質問</h1>
        <p className="mt-2 text-sm text-slate-600">BUYMO ダイレクトのご利用に関するよくあるご質問をまとめました。</p>
      </div>

      {/* はじめての方へ（旧「初めての方へ」をここに統合） */}
      <section className="rounded-2xl bg-accent-600 p-5 text-white">
        <h2 className="font-black">はじめての方へ：BUYMOでできること</h2>
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <Link href="/listings" className="rounded-xl bg-white/15 p-3 hover:bg-white/25"><b>個人売買</b><br /><span className="text-xs text-white/85">オーナーから直接買う・売る</span></Link>
          <Link href="/listings/valuation" className="rounded-xl bg-white/15 p-3 hover:bg-white/25"><b>買取査定</b><br /><span className="text-xs text-white/85">プロが無料で査定</span></Link>
          <Link href="/sell" className="rounded-xl bg-white/15 p-3 hover:bg-white/25"><b>出品する</b><br /><span className="text-xs text-white/85">かんたん・おまかせ出品</span></Link>
          <Link href="/fc" className="rounded-xl bg-white/15 p-3 hover:bg-white/25"><b>FC加盟店募集</b><br /><span className="text-xs text-white/85">未経験の方も事業者の方も</span></Link>
        </div>
      </section>

      {FAQ.map((g) => (
        <section key={g.category}>
          <h2 className="mb-3 text-lg font-black text-navy-700">{g.category}</h2>
          <div className="space-y-2">
            {g.items.map((it) => (
              <details key={it.q} className="group rounded-xl border border-slate-200 bg-white p-4">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-3 font-bold text-navy-800 marker:hidden">
                  <span><span className="text-accent-600">Q. </span>{it.q}</span>
                  <span className="mt-0.5 shrink-0 text-slate-400 transition group-open:rotate-45">＋</span>
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{it.a}</p>
                <FaqHelpful question={it.q} />
              </details>
            ))}
          </div>
        </section>
      ))}

      <div className="rounded-2xl bg-navy-50 p-6 text-center">
        <p className="font-black text-navy-800">解決しないときは、AIチャットへ</p>
        <p className="mt-1 text-sm text-slate-600">24時間いつでもお答えします。それでも解決しなければ、そのまま担当スタッフにおつなぎします。</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <FaqChatButton />
          <Link href="/contact" className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50">お問い合わせフォーム <ArrowRight className="h-4 w-4" /></Link>
          <Link href="/listings/valuation" className="inline-flex items-center rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50">無料査定を試す</Link>
        </div>
      </div>
    </div>
  );
}
