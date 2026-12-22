// /escrow の案内：流れ図・特に重要な注意事項・エスクローを使わない場合・チャット／現車確認・消費税。
// 赤文字は、あとで揉めやすい点（重要な注意事項と、エスクローなしのリスク）だけに使う。
import Link from 'next/link';
import { AlertTriangle, ArrowDown, Camera, Eye, FileCheck2, HandCoins, KeyRound, Lock, MessageSquare, Store, User, UserCheck, type LucideIcon } from 'lucide-react';
import { CHAT_IMAGE_FORMATS_LABEL, CHAT_IMAGE_MAX_MB, CHAT_VIDEO_FORMATS_LABEL, CHAT_VIDEO_MAX_MB } from '@/lib/chat-attachment';

type FlowStep = { icon: LucideIcon; title: string; desc: string; danger?: boolean };

const COMMON_FLOW: FlowStep[] = [
  { icon: MessageSquare, title: 'チャットで相談', desc: '状態・価格・引き渡し方法を確認。写真や動画も送れます。' },
  { icon: UserCheck, title: '双方が承認', desc: '条件に合意し、会う日程を確定。住所などはここまで出しません。' },
  { icon: Eye, title: '現車確認', desc: '売り手が承認した日時にだけ伺います（希望する場合）。' },
];
const WITH_ESCROW: FlowStep[] = [
  { icon: Lock, title: '支払い：BUYMOへお預け', desc: '売り手にはまだ送金されません。' },
  { icon: KeyRound, title: '引き渡し・受け取り確認', desc: '買い手が現車を掲載内容と照合します。' },
  { icon: FileCheck2, title: '名義変更', desc: 'BUYMOが代行し、完了を確認します。' },
  { icon: HandCoins, title: '売り手へ送金', desc: '受け取り確認と名義変更の両方が終わってから。' },
];
const WITHOUT_ESCROW: FlowStep[] = [
  { icon: HandCoins, title: '支払い：当事者間で直接', desc: 'BUYMOは代金を預かりません。', danger: true },
  { icon: KeyRound, title: '引き渡し', desc: '日時・場所・渡す物を当事者間で決めて行います。' },
  { icon: FileCheck2, title: '名義変更', desc: '期限と担当を決め、当事者間で行います。' },
];

function FlowList({ steps, start, tone }: { steps: FlowStep[]; start: number; tone: string }) {
  return (
    <ol start={start}>
      {steps.map((s, i) => {
        const Icon = s.icon;
        return (
          <li key={s.title}>
            {i > 0 && <ArrowDown className="mx-auto my-1 h-5 w-5 text-slate-400" aria-hidden="true" />}
            <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-white ${tone}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
              <div className="min-w-0">
                <p className="font-black text-navy-800">{start + i}. {s.title}</p>
                <p className={`mt-0.5 text-sm ${s.danger ? 'font-bold text-red-700' : 'text-slate-600'}`}>{s.desc}</p>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function EscrowFlowChart() {
  return (
    <section id="flow" className="scroll-mt-20" data-testid="escrow-flow-chart">
      <h2 className="mb-1 text-xl font-black text-navy-800">取引の流れ図（エスクローあり・なし）</h2>
      <p className="mb-4 text-sm text-slate-500">現車確認までは同じです。支払いのところから分かれます。</p>
      <div className="rounded-2xl bg-slate-50 p-4 sm:p-6">
        <div className="mx-auto max-w-md">
          <p className="mb-2 text-center text-sm font-black text-navy-800">はじめは共通</p>
          <FlowList steps={COMMON_FLOW} start={1} tone="bg-navy-500" />
        </div>
        <div className="my-4 flex items-center gap-3">
          <span className="h-px flex-1 bg-slate-300" />
          <span className="text-sm font-black text-navy-800">ここで支払い方法を選ぶ</span>
          <span className="h-px flex-1 bg-slate-300" />
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-3 sm:p-4">
            <h3 className="mb-3 text-center font-black text-emerald-800">エスクローあり（BUYMOが代金を保管）</h3>
            <FlowList steps={WITH_ESCROW} start={4} tone="bg-emerald-700" />
          </div>
          <div className="rounded-2xl border-2 border-slate-300 bg-white p-3 sm:p-4">
            <h3 className="mb-3 text-center font-black text-slate-700">エスクローなし（直接取引0円）</h3>
            <FlowList steps={WITHOUT_ESCROW} start={4} tone="bg-slate-500" />
          </div>
        </div>
      </div>
    </section>
  );
}

export const IMPORTANT_NOTICES: { title: string; desc: string }[] = [
  { title: '入金確認の前に車両・書類を渡さない。受け取り確認の前に支払いを確定しない', desc: '売り手は、取引画面で代金のお預かりを確認してから車両と書類を渡してください。買い手は、現車が説明どおりか確かめてから「受け取り確認」をしてください。' },
  { title: '「外の口座へ振り込んで」「直接振り込んで」は詐欺の恐れがあります', desc: 'エスクローの代金は、取引画面の案内以外の方法で支払わないでください。別の口座・電子マネー・前払いを求められたら、支払わずに通報してください。' },
  { title: '住所・電話番号・正確な保管場所は、双方が承認するまで教えない・聞かない', desc: '承認までにやり取りする場所は市区町村までにしてください。写真や動画に、自宅や表札、ナンバーが写り込んでいないかも確認してください。' },
  { title: '現車確認は売り手の承認後だけ。無断の訪問は禁止です', desc: 'チャットの「日程調整」で日時が確定してから伺ってください。場所を知っていても、約束のない訪問はできません。' },
  { title: '名義変更が終わるまで、売り手に自動車税などの負担が残ります', desc: '自動車税は4月1日時点の名義人に課税されます。名義変更は譲渡から15日以内と法律で決まっています。書類は案内された期限までにそろえてください。' },
  { title: '車の状態・事故歴・走行距離は、現車と書類の両方で確かめる', desc: '車検証や整備記録簿と照らし合わせ、聞いたこと・答えたことはチャットに残してください。口頭だけの約束は、あとで確認できません。' },
  { title: 'キャンセルと返金の条件は、取引の前に合意する', desc: 'いつまでなら取りやめられるか、陸送費などの実費は誰が負担するかを、支払いの前にチャットで決めてください。' },
];

export function ImportantNotices() {
  return (
    <section id="important" data-testid="escrow-important" className="scroll-mt-20 rounded-2xl border-2 border-red-300 bg-red-50 p-4 sm:p-6">
      <h2 className="flex items-center gap-2 text-xl font-black text-red-700"><AlertTriangle className="h-6 w-6 shrink-0" aria-hidden="true" />特に重要な注意事項</h2>
      <p className="mt-1 text-sm text-slate-700">あとでトラブルになりやすい7つの点です。取引を始める前に、売り手・買い手の両方が必ずお読みください。</p>
      <ol className="mt-4 space-y-3">
        {IMPORTANT_NOTICES.map((n, i) => (
          <li key={n.title} className="rounded-xl border border-red-200 bg-white p-4">
            <p className="font-black text-red-700">{i + 1}. {n.title}</p>
            <p className="mt-1 text-sm text-slate-700">{n.desc}</p>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm text-slate-700">キャンセルの詳しい決まりは<Link href="/cancellation" className="text-accent-600 underline">キャンセルポリシー</Link>をご覧ください。</p>
    </section>
  );
}

const DIRECT_STEPS = [
  { title: 'チャットで条件を話し合う', desc: '価格、車の状態、引き渡しの日と方法、名義変更の担当と期限、キャンセルの条件を決めます。' },
  { title: '双方が承認してから、必要な個人情報だけを伝える', desc: '承認の前は、住所・電話番号・正確な場所を出さないでください。電話番号・メール・LINEなどの連絡先は、チャットに書いても安全のため自動で伏せられます。' },
  { title: '現車を確認する（売り手の承認制）', desc: '「日程調整」で日時が確定してから伺います。車検証・整備記録簿も一緒に確認します。' },
  { title: '支払い・引き渡し・名義変更を当事者間で行う', desc: '支払いと、車両・鍵・書類の受け渡しは同じ場で行い、受領書を残すことをおすすめします。名義変更が終わったら、新しい車検証の写しを売り手に送ります。' },
];

export function DirectDealFlow() {
  return (
    <section id="direct" className="scroll-mt-20" data-testid="escrow-direct-flow">
      <h2 className="mb-1 text-xl font-black text-navy-800">エスクローを使わない場合の流れ</h2>
      <p className="mb-4 text-sm text-slate-500">直接取引0円では、条件の確認から名義変更までを売り手と買い手で進めます。</p>
      <ol className="space-y-3">
        {DIRECT_STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-navy-500 text-sm font-black text-white">{i + 1}</span>
            <div className="min-w-0">
              <h3 className="font-black text-navy-800">{s.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{s.desc}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-4 rounded-xl border-2 border-red-300 bg-red-50 p-4">
        <p className="flex gap-2 font-black text-red-700"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />BUYMOは代金を保管しないため、詐欺や未払いのリスクが高くなります</p>
        <p className="mt-1 text-sm text-slate-700">代金の送金保留や返金の調整はできません。支払い後に車が届かない、車を渡したのに支払われないといった場合も、当事者間で解決していただきます。不安がある取引では、エスクローをご利用ください。</p>
      </div>
    </section>
  );
}

export function ChatAndVisitGuide() {
  return (
    <section id="chat" className="scroll-mt-20" data-testid="escrow-chat-visit">
      <h2 className="mb-4 text-xl font-black text-navy-800">チャットと現車確認</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="flex items-center gap-2 font-black text-navy-800"><Camera className="h-5 w-5 text-navy-500" aria-hidden="true" />チャットで画像・動画を送れます</h3>
          <p className="mt-1 text-sm text-slate-600">入力欄の左にある「写真・動画」から選び、送る前にプレビューで確認できます。</p>
          <dl className="mt-3 divide-y divide-slate-100 text-sm">
            <div className="py-2"><dt className="font-bold text-navy-800">画像</dt><dd className="text-slate-600">{CHAT_IMAGE_FORMATS_LABEL}／1枚{CHAT_IMAGE_MAX_MB}MBまで</dd></div>
            <div className="py-2"><dt className="font-bold text-navy-800">動画</dt><dd className="text-slate-600">{CHAT_VIDEO_FORMATS_LABEL}／1本{CHAT_VIDEO_MAX_MB}MBまで（目安：1080pで約30秒）</dd></div>
            <div className="py-2"><dt className="font-bold text-navy-800">送れないもの</dt><dd className="text-slate-600">実行ファイル・圧縮ファイル・文書など、写真と動画以外のファイル</dd></div>
          </dl>
          <p className="mt-2 text-xs text-slate-500">1通につき1つ送れます。傷やエンジンの始動音は、動画で残すと伝わりやすくなります。</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5" id="visit">
          <h3 className="flex items-center gap-2 font-black text-navy-800"><Eye className="h-5 w-5 text-navy-500" aria-hidden="true" />現車確認は承認制です</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-600">
            <li>車両ページに出るのは都道府県までです。承認の前にチャットで伝えるのは、市区町村までにしてください。</li>
            <li>チャットの「日程調整」で候補日時を出し、相手が選ぶと確定します。確定した予定は、どちらからでも取り消せます。</li>
            <li>正確な場所と地図は、日程の確定後に売り手が承認したときだけ、買い手のチャット画面に表示されます。売り手はいつでも取り消せます。期限が過ぎると見られなくなり、買い手が見た日時は売り手に表示されます。</li>
          </ul>
          <p className="mt-3 text-sm font-bold text-navy-800">安全のために</p>
          <ul className="mt-1 list-disc space-y-1.5 pl-5 text-sm text-slate-600">
            <li>昼間の明るい時間に会う</li>
            <li>家族や友人に同行してもらう</li>
            <li>商業施設の駐車場など、人目のある公共の場所を選ぶ</li>
            <li>試乗は、任意保険の補償範囲と運転免許証を確かめてから</li>
          </ul>
        </div>
      </div>
    </section>
  );
}

export function ConsumptionTaxGuide() {
  return (
    <section id="tax" className="scroll-mt-20" data-testid="escrow-tax">
      <h2 className="mb-1 text-xl font-black text-navy-800">車両価格と消費税</h2>
      <p className="mb-4 text-sm text-slate-500">だれから買うかで、消費税の扱いが変わります。</p>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="flex items-center gap-2 font-black text-navy-800"><Store className="h-5 w-5 text-navy-500" aria-hidden="true" />販売店の在庫を個人が買う場合</h3>
          <p className="mt-2 text-sm text-slate-600">販売店が定める消費税がかかります。車両ページの価格は消費税を含む税込です。登録費用などの諸費用と税の内訳は、販売店のお見積りでご確認ください。</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="flex items-center gap-2 font-black text-navy-800"><User className="h-5 w-5 text-navy-500" aria-hidden="true" />個人どうしで売買する場合</h3>
          <p className="mt-2 text-sm text-slate-600">事業ではない個人の売買は、車両価格に消費税がかかりません。エスクロー手数料や名義変更代行などBUYMOへお支払いいただく料金は、消費税を含む税込です。</p>
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-500">車両ページの「販売店」「ユーザー」の表示で見分けられます。</p>
    </section>
  );
}
