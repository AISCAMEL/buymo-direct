import { LegalLayout, LegalSection } from '@/components/LegalLayout';
import { OPERATOR } from '@/lib/operator';

export const metadata = {
  title: 'キャンセルポリシー',
  description: 'BUYMO ダイレクトのキャンセル・返金に関する取り扱いを定めたポリシーです。エスクロー入金前後・受け取り確認の前後・名義変更や書類不備・直接取引0円の扱い、返金方法をご案内します。',
  alternates: { canonical: '/cancellation' },
};

// 買取（お客様の車を買い取る取引）のキャンセル規定。2026-12-17 決定。決定済みの内容だけを載せ、条件を補わない。
const KAITORI_STAGES = [
  { stage: '査定・申込の段階', result: '無料', note: 'キャンセルに費用はかかりません。' },
  { stage: '契約後・引渡し前', result: '事務手数料20,000円＋発生済みの実費', note: 'キャンセルの際は、事務手数料20,000円と、すでに発生している実費をご負担いただきます。' },
  { stage: '引渡し後・支払い後・名義変更開始後', result: '原則キャンセル不可（個別相談）', note: '原則としてキャンセルはお受けできません。個別にご相談ください。' },
];

export default function CancellationPage() {
  return (
    <LegalLayout title="キャンセルポリシー" updated="2026-12-21">
      <nav aria-label="キャンセル規定の種類" className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="font-bold text-slate-900">取引の種類によって規定が異なります</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li><a href="#kaitori" className="text-accent-600 underline">買取（車を買い取ってもらう場合）のキャンセル規定</a></li>
          <li><a href="#c2c" className="text-accent-600 underline">個人間売買（エスクロー等）のキャンセル規定</a></li>
        </ul>
      </nav>

      <section id="kaitori" aria-labelledby="kaitori-heading" className="scroll-mt-24">
        <h2 id="kaitori-heading" className="border-l-4 border-accent-600 pl-3 text-lg font-black text-slate-900">買取のキャンセル規定</h2>
        <p className="mt-3">お客様の車を買い取る「買取」の取引に適用する規定です。個人間売買には適用しません。</p>
        <ol className="mt-3 space-y-3">
          {KAITORI_STAGES.map((s, i) => (
            <li key={s.stage} className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-bold text-slate-500">段階{i + 1}</p>
              <h3 className="font-bold text-slate-900">{s.stage}</h3>
              <p className="mt-1 text-base font-black text-accent-600">{s.result}</p>
              <p className="mt-1">{s.note}</p>
            </li>
          ))}
        </ol>
      </section>

      <div id="c2c" className="scroll-mt-24 border-t border-slate-200 pt-6">
        <h2 className="border-l-4 border-accent-600 pl-3 text-lg font-black text-slate-900">個人間売買（エスクロー等）のキャンセル規定</h2>
        <p className="mt-3">以下の前文と第1条〜第11条は、個人間売買（ダイレクト販売）向けの規定です。買取には適用しません。</p>
      </div>

      <p>
        本ポリシーは、{OPERATOR.companyName}（以下「当社」）が提供する {OPERATOR.serviceName}（以下「当サービス」）における取引のキャンセルおよび返金の取り扱いを定めるものです。利用者は、本ポリシーに同意のうえ取引を行うものとします。本ポリシーは利用規約の一部を構成します。
      </p>

      <LegalSection heading="第1条（当社の立場）">
        <p>個人間売買（ダイレクト販売／C2C）において、当社は売買の当事者ではなく、場の提供およびエスクロー（代金保全）等の取引補助を行う立場です。キャンセルの可否・条件は、取引の進行段階に応じて本ポリシーに従います。</p>
      </LegalSection>

      <LegalSection heading="第2条（入金前のキャンセル）">
        <p>エスクローへの入金が完了する前は、買主・売主いずれの都合であっても、原則として無料でキャンセルできます。ただし、相手方・当社に実費が発生している場合は、その負担をお願いすることがあります。</p>
      </LegalSection>

      <LegalSection heading="第3条（エスクロー入金後のキャンセル）">
        <p>買主がエスクローへ入金した後のキャンセルは、次のとおり取り扱います。</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><span className="font-bold">買主都合の場合</span>：名義変更・陸送・車庫証明等の手配に着手する前であれば、すでに発生した決済手数料その他の実費を差し引いた額を返金します。手配着手後は、当該実費（代行着手金・陸送手配料・決済手数料等）をご負担いただきます。</li>
          <li><span className="font-bold">売主都合の場合</span>：買主へ全額を返金します。正当な理由のない直前キャンセルや、繰り返しの売主都合キャンセルは、アカウント利用停止等の対象となることがあります。</li>
          <li><span className="font-bold">車両・書類に問題が判明した場合</span>：第5条から第7条および「クレーム・返品対応ポリシー」に従って取り扱います。</li>
        </ul>
        <p>エスクロー決済を利用する取引のエスクロー手数料（買主・売主の双方から同額）、名義変更代行（エスクロー利用時は必須・買主負担）および車庫証明の取得代行（任意・ご希望の場合のみ）の金額は、「特定商取引法に基づく表記」のとおりです。名義変更代行・車庫証明の取得代行に着手した後は、上記の実費の対象となります。車庫証明は原則としてお客様ご自身で取得し当社へ送付していただくものです。</p>
      </LegalSection>

      <LegalSection heading="第4条（名義変更着手後・受け渡し後）">
        <p>名義変更手続きに着手した後、または車両の受け渡しが完了した後の、買主・売主の都合によるキャンセルは、原則としてお受けできません。ただし、受け取り確認の前に車両が掲載内容・事前の説明と異なる場合は第5条、名義変更・必要書類に不備がある場合は第7条に従います。</p>
      </LegalSection>

      <LegalSection heading="第5条（受け取り確認前に車両が説明と異なる場合）">
        <p>受け取り確認の前に、車両の状態・装備・走行距離・修復歴等が掲載内容または事前の説明と異なる場合、買主は受け取り確認を行わず、写真を撮影のうえ速やかに当社へご連絡ください。当社は、買主・売主の双方から事情を伺い、掲載内容・写真・取引チャットのやり取り等の記録にもとづいて事実を確認し、間に入って調整します。確認が終わるまで、売主への送金を保留することができます。調整の結果として、状態の是正・修理対応・代金の調整・取引の取りやめや返金等を協議する場合があります。協議の結果は事実確認の内容と当事者の協議によって決まり、当社が特定の結果（キャンセル・返金等）を保証するものではありません。</p>
      </LegalSection>

      <LegalSection heading="第6条（受け取り確認・送金後）">
        <p>買主が受け取り確認を行い、売主への送金が完了した後は、受け取り後に生じた不具合・故障・消耗・経年劣化等を理由とするキャンセル・返金の対象には、原則としてなりません。</p>
        <p>ただし、売主が知りながら隠していた不具合・事故歴・修復歴、または走行距離等に関する虚偽の説明もしくは重要な事実の不告知が確認できた場合は、売主の責任となります。この場合、買主は根拠となる記録（写真・整備工場の所見・やり取り等）を添えて当社へご連絡ください。当社は当事者間の協議を支援します。送金の完了後は当社が代金を預かっていないため、当社による返金を保証するものではありません。受け取り確認の後であっても、送金前にこうした事実が疑われる場合は、確認が終わるまで送金を保留することがあります。</p>
      </LegalSection>

      <LegalSection heading="第7条（名義変更・必要書類の不備）">
        <p>エスクローを利用する取引の名義変更は当社が対応し、完了まで確認・案内します。必要書類の不足や記載不備がある場合は、売主・買主に再提出やご協力をお願いします。名義変更が完了するまでは、受け取り確認の有無にかかわらず売主への送金は行いません。書類がそろわないなどの理由で名義変更ができない場合の取引の取りやめ・返金等は、原因と状況に応じて当事者と協議のうえ取り扱い、原因のある当事者に実費をご負担いただくことがあります。</p>
      </LegalSection>

      <LegalSection heading="第8条（直接取引0円の場合）">
        <p>エスクローを利用しない直接取引（直接取引0円）では、当社は代金を預かっていないため、本ポリシーに定める返金手続きの対象になりません。代金の預かり・送金の保留・預かり金を原資とする返金の調整等、エスクローを前提とする保護は適用されず、キャンセル・返金を含む代金の支払い・受け取りや受け渡し後のトラブルは、原則として当事者間で解決していただきます。代金の保全を希望される場合は、エスクロー決済のご利用をご検討ください。</p>
      </LegalSection>

      <LegalSection heading="第9条（返金の方法・時期）">
        <p>返金は、当社がエスクローで代金をお預かりしている場合に限り、保全している代金から本ポリシーに定める実費等を差し引いた額を、原則として買主の指定口座へ行います。返金時期は、キャンセル成立の確認後、通常5〜10営業日以内を目安とします。決済事業者の返金処理期間により前後する場合があります。</p>
      </LegalSection>

      <LegalSection heading="第10条（クーリング・オフ等）">
        <p>個人間売買（ダイレクト販売）は、当事者である個人売主による売買であり、特定商取引法上の通信販売のクーリング・オフ制度は適用されません。返品・解除の可否は本ポリシーおよびクレーム・返品対応ポリシーによります。当社または加盟店が売主となる取引については、別途定める条件に従います。</p>
      </LegalSection>

      <LegalSection heading="第11条（お問い合わせ）">
        <p>キャンセル・返金に関するご相談は、取引ページのチャット、または<a href="/contact" className="text-accent-600 underline">お問い合わせ</a>よりご連絡ください。</p>
      </LegalSection>
    </LegalLayout>
  );
}
