import { LegalLayout } from '@/components/LegalLayout';
import { CARD_MAX_YEN, INSTALLMENT_FEE, INSTALLMENT_RATE, LOAN_APR_FROM } from '@/lib/constants';
import { formatYen } from '@/lib/format';
import { OPERATOR } from '@/lib/operator';
import { getPricingConfig } from '@/lib/settings';
import { escrowFeeRuleOf, type PricingConfig } from '@/lib/pricing-config';
import { escrowFeeRuleLabel, escrowFeeRegularLabel, isEscrowFeeCampaignActive, campaignEndLabel } from '@/lib/escrow-fee';
import { titleServiceFee } from '@/lib/title-service';
import { PHONE_DISPLAY, PHONE_HOURS } from '@/lib/contact';

export const dynamic = 'force-dynamic';
export const metadata = { title: '特定商取引法に基づく表記', alternates: { canonical: '/tokushoho' } };

function buildRows(escrowFeeLabel: string, cfg: PricingConfig, campaignText = ''): { label: string; value: string }[] {
  return [
  { label: '販売事業者', value: OPERATOR.corporateNumber ? `${OPERATOR.companyName}（法人番号 ${OPERATOR.corporateNumber}）` : OPERATOR.companyName },
  { label: '運営統括責任者', value: OPERATOR.representative },
  { label: '所在地', value: OPERATOR.address },
  { label: '店舗', value: `${OPERATOR.storeName}（所在地と同じ／${OPERATOR.url}/store/iwaki）` },
  { label: '電話番号', value: `${PHONE_DISPLAY}（お問い合わせ窓口・${PHONE_HOURS}）／${OPERATOR.phone}（担当直通）` },
  { label: 'メールアドレス', value: OPERATOR.email },
  { label: '古物商許可番号', value: OPERATOR.antiqueDealerLicense },
  ...(OPERATOR.invoiceNumber ? [{ label: 'インボイス登録番号', value: OPERATOR.invoiceNumber }] : []),
  { label: '営業時間', value: OPERATOR.businessHours },
  { label: '定休日', value: OPERATOR.closedDays },
  { label: '販売URL', value: OPERATOR.url },
  {
    label: '販売価格',
    value: '各出品ページに表示する車両価格（個人間売買のため出品者が設定）。',
  },
  {
    label: '商品代金以外の必要料金',
    value: `エスクロー手数料（税込・エスクロー決済をご希望・ご選択いただいた取引のみ。買主・売主の双方から同額）：${escrowFeeLabel}（100万円・200万円・400万円ちょうどは下の区分）${campaignText}。買主分は代金とは別にお支払い、売主分は売主への送金額から差し引き。加盟店出品の売主側は加盟店契約による。エスクローを利用しない取引は0円／名義変更代行（エスクロー利用時は必須・買主負担・税込）：普通車 遠隔（出張封印・行政書士込み・標準）${formatYen(titleServiceFee('remote', cfg))}、近隣で封印不要の場合 ${formatYen(titleServiceFee('standard', cfg))}、軽自動車 ${formatYen(titleServiceFee('kei', cfg))}／車庫証明：原則お客様が取得し本部へ送付（取得代行は任意 ${formatYen(cfg.garageProofFee)}）／クレジットカード決済手数料：一括 ${(INSTALLMENT_RATE * 100).toFixed(1)}%、2回払い ${formatYen(INSTALLMENT_FEE)}／提携ローン 年率${LOAN_APR_FROM}%〜（審査により決定）・ローン手数料 3.6%（下限 ¥11,000）。陸送費等は別途。`,
  },
  {
    label: '役務の分担（エスクロー利用時）',
    value: `BUYMOが行うこと：代金の保全と名義変更完了後の売主への送金、名義変更代行（必須）、車庫証明の取得代行（任意・ご希望の方のみ）。お客様が行うこと：車庫証明の取得と本部への送付（原則お客様）、名義変更に必要な書類のご用意・ご返送、任意保険の手配、車両の受け取り。BUYMOがすべての手続きを行うものではありません。`,
  },
  { label: '支払方法', value: `銀行振込（エスクロー）、クレジットカード（Square・${CARD_MAX_YEN / 10000}万円まで・一括または2回払い）、提携ローン、現金（直接取引）。` },
  { label: '支払時期', value: 'エスクロー決済：購入手続き時に代金を保全。現金：受け渡し時。' },
  {
    label: '商品の引渡時期',
    value: '現車確認・名義変更等の手続き完了後、両当事者の合意した日時に引き渡し。',
  },
  {
    label: '申込みの有効期限',
    value: '各出品・査定の有効期限は当サービス上の表示によります。表示がない場合、出品の掲載期間中または査定提示後7日以内を目安とします。',
  },
  {
    label: '返品・キャンセル',
    value: '取引開始後〜入金保全までの間はキャンセル可能。現車確認後・名義変更後のキャンセルは原則不可。瑕疵等のトラブルは係争対応の上、個別に対応します。中古品のため、お客様都合による返品は原則お受けできません（契約不適合がある場合を除く）。',
  },
  {
    label: 'パーツオークションの取扱い',
    value: 'パーツ・用品のオークションは、入札の撤回・落札後のキャンセルはできません（出品者都合を除く）。パーツは買取保証の対象外です。商品の状態・適合は各出品の記載によります。',
  },
  {
    label: '動作・品質（契約不適合責任）',
    value: '車両・物品は中古品であり、状態は各出品ページの記載および現車確認によります。修復歴・事故歴は出品者に表示義務があります。引渡し後に表示と異なる重大な契約不適合が判明した場合は、法令に従い個別に対応します。',
  },
  ];
}

export default async function TokushohoPage() {
  const cfg = await getPricingConfig();
  const escrowFeeLabel = escrowFeeRuleLabel(escrowFeeRuleOf(cfg));
  const rule = escrowFeeRuleOf(cfg);
  const campaignText = isEscrowFeeCampaignActive(rule)
    ? `。キャンペーン期間（日本時間 ${campaignEndLabel(rule.campaign)}まで）に開始したエスクロー取引に適用し、終了後は通常料金（${escrowFeeRegularLabel(rule)}）。キャンペーンはエスクロー手数料のみが対象`
    : '';
  const ROWS = buildRows(escrowFeeLabel, cfg, campaignText);
  return (
    <LegalLayout title="特定商取引法に基づく表記" updated="2026-12-21">
      <p>
        当サービスは個人間（C2C）売買を仲介するプラットフォームです。各取引の売主は出品者個人ですが、
        プラットフォーム運営および当社が提供する役務（エスクロー・名義変更代行等）について、以下のとおり表示します。
      </p>
      <table className="w-full border-collapse text-sm">
        <tbody>
          {ROWS.map((r) => (
            <tr key={r.label} className="border-b border-slate-200 align-top">
              <th className="w-40 bg-slate-50 px-3 py-3 text-left font-bold text-slate-700">{r.label}</th>
              <td className="px-3 py-3 text-slate-700">{r.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </LegalLayout>
  );
}
