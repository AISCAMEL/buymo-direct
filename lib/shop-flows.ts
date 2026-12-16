// 掲載店・加盟店の「申込から開始まで」の流れ（第1段階モック用）。
// 誰が（店舗側／BUYMO側／自動）何をするかを示す。実メール送信・実アップロード・実申込の仕組みはまだ無い（見た目だけ）。
// 掲載店の流れと加盟店の流れは混ぜない。

export type FlowActor = 'shop' | 'buymo' | 'auto';
export const FLOW_ACTOR_LABEL: Record<FlowActor, string> = {
  shop: '店舗側',
  buymo: 'BUYMO側（担当者）',
  auto: 'BUYMO側（自動）',
};

export type FlowStep = {
  title: string;
  actor: FlowActor;
  /** 何をするか */
  body: string;
  /** モックでの扱い（例：実際には送信しない） */
  mock?: string;
  /** 加盟店だけの特典が始まる段階 */
  perkStart?: boolean;
};

export const LISTING_FLOW: FlowStep[] = [
  { title: '掲載店募集ページを見る', actor: 'shop', body: 'BUYMO Direct 掲載店募集ページで、掲載無料・問い合わせごとの成果課金という仕組みを確認します。' },
  { title: '申込フォームを送る', actor: 'shop', body: '店舗名・所在地・業態・在庫台数・古物商許可番号・担当者の連絡先を入力して送信します。', mock: '見た目だけ。送信はできません' },
  { title: '資料・掲載ガイドラインが届く', actor: 'auto', body: '申込を受け付けたことと、サービス資料・掲載ガイドライン（載せてよい車・書き方・禁止事項）を自動メールでお送りします。', mock: '実際のメールは送りません' },
  { title: '必要書類をアップロード', actor: 'shop', body: '古物商許可証の写し、本人確認書類（法人は登記事項証明書など）を、メールの案内からアップロードします。', mock: '見た目だけ。アップロードはできません' },
  { title: '審査', actor: 'buymo', body: 'BUYMOの担当者が、書類と申込内容を確認します。必要に応じて電話・メールで確認します。' },
  { title: '審査OKのお知らせ', actor: 'auto', body: '審査の結果と、アカウント発行の手順をメールでお知らせします。', mock: '実際のメールは送りません' },
  { title: 'アカウント発行', actor: 'buymo', body: 'お店の管理画面のアカウントを発行し、店舗ページを用意します。' },
  { title: '掲載前の確認', actor: 'shop', body: '掲載方法、問い合わせへの対応（返信の目安・チャットの使い方）、課金の手順（対象になる問い合わせ・請求の流れ）、違反時のルールを確認し、同意します。' },
  { title: '掲載開始', actor: 'shop', body: '在庫を載せると、BUYMO掲載店のバッジ付きで表示され、お客様から問い合わせが届くようになります。' },
];

export const FRANCHISE_FLOW: FlowStep[] = [
  { title: '加盟店募集ページを見る', actor: 'shop', body: 'BUYMO加盟店募集ページで、研修・買取案件のご紹介・優先表示などの仕組みを確認します。' },
  { title: '資料請求・セミナー申込', actor: 'shop', body: '資料請求、またはオンラインセミナー（説明会）に申し込みます。', mock: '見た目だけ。送信はできません' },
  { title: 'ステップメールでご案内', actor: 'auto', body: '数回に分けて、仕組み・収益の考え方・研修・課金・ルールをメールでご案内します。', mock: '実際のメールは送りません' },
  { title: '担当者から電話・個別相談', actor: 'buymo', body: 'BUYMOの担当者からお電話し、営業エリアやご経験に合わせて個別にご相談します。' },
  { title: '加盟申込', actor: 'shop', body: '内容に納得いただいたうえで、加盟を申し込みます。' },
  { title: '必要書類の送付', actor: 'shop', body: '古物商許可証の写し、本人確認書類、事業の概要などをお送りします。', mock: '見た目だけ。アップロードはできません' },
  { title: '加盟審査', actor: 'buymo', body: 'BUYMOの担当者が、書類・面談の内容・営業エリアを確認します。' },
  { title: '審査OKのお知らせ', actor: 'auto', body: '審査の結果と、契約の手順をメールでお知らせします。', mock: '実際のメールは送りません' },
  { title: '契約・お支払い', actor: 'shop', body: '加盟契約を結び、契約で定めた費用をお支払いいただきます（費用は説明会・資料でご案内）。' },
  { title: '研修', actor: 'buymo', body: '査定・買取の進め方、お客様対応、ルールを研修でお伝えします。', perkStart: true },
  { title: '開始：掲載・買取案件の配分・優先表示', actor: 'buymo', body: '加盟店バッジで掲載を始め、エリアに応じて買取案件をご紹介します。BUYMO Directでの優先表示もここから始まります。', perkStart: true },
];

/** 加盟店だけの特典（掲載店には無い） */
export const FRANCHISE_PERKS = ['研修', '買取案件の配分', 'BUYMO Directでの優先表示'] as const;

/** キャンペーン案（金額は出さない。適用対象は未確定） */
export const CAMPAIGN_PLAN = {
  status: '案（未確定）',
  phases: [
    { label: '開始から1か月目', state: '無料', note: '問い合わせごとの課金はかかりません' },
    { label: '2〜3か月目', state: '半額', note: '問い合わせごとの課金が通常の半分です' },
    { label: '4か月目から', state: '通常課金', note: '通常の問い合わせ課金になります' },
  ],
  /** 適用対象の案。未確定 */
  appliesTo: [
    { who: 'BUYMO掲載店', plan: '適用する案', note: '掲載開始日から数える' },
    { who: 'BUYMO加盟店', plan: '未定（要判断）', note: '加盟店の問い合わせ課金に適用するか、加盟契約の条件と合わせて決める' },
  ],
} as const;
