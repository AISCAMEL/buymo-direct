import { SITE_BASE } from '@/lib/seo';
import { OPERATOR } from '@/lib/operator';
import { PHONE_DISPLAY, PHONE_HOURS } from '@/lib/contact';
// AI・LLM 向けのサイト概要（llms.txt 準拠）。生成AI検索での理解・引用を助ける。
export const dynamic = 'force-static';

const BASE = SITE_BASE;

export function GET() {
  const body = `# BUYMO ダイレクト（バイモ）

> 買取保証つきの中古車オンライン・ダイレクト販売／個人間売買プラットフォーム。出品・検索・チャット相談・エスクロー決済・名義変更代行・陸送手配・故障保証・マイカーローンまでオンラインで完結します。運営：合同会社アイズ（古物商 ${OPERATOR.antiqueDealerLicense}）。

## これは何か
- 中古車の「個人間売買（C2C）」と「ダイレクト販売（B2C）」を、第三者（BUYMO）が間に入って安全に仲介するサービスです。
- 代金はエスクロー（第三者保全）でお預かりし、名義変更・受け渡しまで完了してから売主へ送金します。
- カババ等の個人間売買サービスと同種ですが、名義変更代行や車庫証明代行を相場より安く提供し、総額の「おトク」を可視化しています。

## 主なサービス・特徴
- 買取保証つき：売れ残りの不安なく出品できる
- エスクロー決済（代金の第三者保全）＋カード決済（少額）／銀行振込
- エスクロー手数料：買い手・売り手の双方から同額（車両価格100万円まで各19,800円／200万円まで各39,800円／400万円まで各59,800円／それ以上各79,800円。2027年3月31日まではリリースキャンペーンで半額：各9,900円／19,900円／29,900円／39,900円）
- 名義変更代行（エスクロー利用時は必須・買い手負担）：普通車・遠隔（出張封印・行政書士込み）69,800円が標準、近隣で封印不要は49,800円、軽自動車39,800円
- 車庫証明はお客様が取得して本部へ送付が基本。取得代行は任意で18,000円
- 陸送手配（お届け先から自動見積）
- 故障保証（オークネット保証の料金表で自動計算。国産・輸入対応）
- マイカーローン仮審査（月々・総支払額シミュレーション付き）
- パーツオークション（ヤフオク形式）
- AIチャットによる相談サポート（会員向け・加盟店向けで切替）
- 加盟店（車のプロ・行政書士・整備工場等）の募集

## 車を探す・売る
- [トップ](${BASE}/): 個人売買・買取査定の入口
- [車を探す（在庫一覧）](${BASE}/listings): メーカー・車種・エリア・価格で検索
- [買取価格の目安を確認](${BASE}/listings/valuation): 約1分の入力で買取額の目安
- [車買取・無料査定の専用サイト](https://kaitori.buymo.me/): 福島県いわき市の本店による車買取。車種別・福島県内の地域別の案内
- [車を出品する（個人売買・ダイレクト販売）](${BASE}/sell)
- [おまかせ出品](${BASE}/sell/omakase): 写真と情報を送るだけの出品
- [廃車・事故車・不動車の買取](${BASE}/haisha)
- [ジャンルから探す](${BASE}/genre)
- [エリアから探す](${BASE}/area): 都道府県別の車買取ページ
- [パーツオークション](${BASE}/parts)

## しくみ・ガイド
- [初めての方へ](${BASE}/about): 売る・買うの流れと安心の仕組み
- [よくある質問](${BASE}/questions): 手数料・エスクロー・名義変更・故障保証などのQ&A
- [エスクロー決済とは](${BASE}/escrow): 代金保全の仕組みと手数料
- [名義変更](${BASE}/transfer)
- [陸送](${BASE}/transport): 料金シミュレーションと申込
- [市場価格くらべ](${BASE}/market)
- [サービス一覧（車のプロに依頼できること）](${BASE}/skills)
- [買取を学ぶ（オンライン講座）](${BASE}/learn)
- [必要書類案内](${BASE}/documents/necessary)
- [写真の撮り方ガイド](${BASE}/documents/pictures)
- [コラム（お役立ち記事）](${BASE}/column)
- [マイカーローン仮審査](${BASE}/loan/apply): 会員登録・ログインが必要

## 店舗・加盟
- [BUYMO 福島いわき本店](${BASE}/store/iwaki): 店舗情報・所在地
- [店舗・掲載店・加盟店一覧](${BASE}/dealers)
- [掲載店募集](${BASE}/for-shops): 販売店向け・無料登録
- [FC加盟店募集](${BASE}/fc)

## 会社・規約
- [会社概要](${BASE}/company)
- [お問い合わせ](${BASE}/contact)
- [特定商取引法に基づく表記](${BASE}/tokushoho)
- [利用規約](${BASE}/terms)
- [プライバシーポリシー](${BASE}/privacy)
- [キャンセルポリシー](${BASE}/cancellation)
- [クレーム・返品対応ポリシー](${BASE}/claims)

## よく聞かれること
- 対応エリア：全国（オンライン完結、陸送手配あり）
- 支払い方法：銀行振込（エスクロー主体）、カード決済（上限30万円）
- 安全性：代金はエスクローで第三者保全。名義変更・受け渡し完了後に送金。
- 事業者：${OPERATOR.companyName}（法人番号 ${OPERATOR.corporateNumber}／インボイス登録 ${OPERATOR.invoiceNumber}）

## 運営者
${OPERATOR.companyName} ／ 代表 ${OPERATOR.representative} ／ ${OPERATOR.address} ／ 電話 ${PHONE_DISPLAY}（${PHONE_HOURS}） ／ お問い合わせ: ${BASE}/contact
`;
  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  });
}
