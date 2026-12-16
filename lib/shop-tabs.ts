// 掲載店募集ページ（/for-shops）の種別タブ（第1段階モック）。
// 種別は URL のクエリ ?type=listing（初期表示）／?type=franchise で指定する。
// 掲載店（通常の無料会員）側には加盟店の特典を出さない。

export const SHOP_TABS = ['listing', 'franchise'] as const;
export type ShopTab = (typeof SHOP_TABS)[number];

/** クエリから種別を決める。未指定・不正な値は掲載店（listing）。 */
export function shopTabFrom(v: string | string[] | undefined): ShopTab {
  const s = Array.isArray(v) ? v[0] : v;
  return s === 'franchise' ? 'franchise' : 'listing';
}

export const shopTabHref = (t: ShopTab) => `/for-shops?type=${t}#tabs`;

export const SHOP_TAB_LABEL: Record<ShopTab, { name: string; sub: string }> = {
  listing: { name: 'BUYMO掲載店', sub: '通常の無料会員' },
  franchise: { name: 'BUYMO加盟店', sub: '研修・案件紹介つき' },
};

/** タブごとの中身。文言だけを持ち、アイコン・見た目はページ側で付ける。 */
export const SHOP_TAB_CONTENT = {
  listing: {
    lead: 'お店の在庫を、BUYMO Directに無料で。',
    intro: '掲載は無料。費用がかかるのは、お客様から問い合わせが届いたときだけの成果課金です。',
    forWhom: ['中古車の販売店', '中古車の買取店', '古物商許可をお持ちの事業者'],
    forWhomNote: '外部の販売店・買取店が、自分のお店のまま在庫を載せる形です。',
    can: [
      { t: '在庫の掲載', b: '販売中の車をBUYMO Directに掲載できます。掲載そのものに費用はかかりません。' },
      { t: '問い合わせの受付', b: 'お客様からの見積・購入の相談がチャットで届き、やりとりが記録に残ります。' },
      { t: '店舗ページ', b: 'お店の紹介・所在地・在庫一覧をまとめたページを公開できます。' },
    ],
    perks: null,
    perksNone: '掲載店は、在庫の掲載と問い合わせの受付に絞った、無料で始められる形です。',
    cta: { label: '掲載を申し込む', href: '/for-shops/apply', note: '審査の際に、問い合わせ課金の単価と条件を個別にご案内します。' },
    flowHref: '/for-shops/flow',
  },
  franchise: {
    lead: 'BUYMOの看板で、車の買取を始める。',
    intro: '車業界がはじめてでも、研修と仕組みで車の買取を始められます。加盟店だけの特典があります。',
    forWhom: ['副業や独立で、車の買取を始めたい方', '車は好きだが、査定の知識はこれからの方', '店舗を構えず、出張で買取をしたい方'],
    forWhomNote: 'BUYMOの看板で買取をする事業者です。在庫を載せたいだけの販売店・買取店は「BUYMO掲載店」をご覧ください。',
    can: [
      { t: '車の買取', b: 'BUYMOの看板で、出張査定・オンライン査定から買取まで行えます。' },
      { t: '在庫の掲載', b: '買い取った車をBUYMO Directに載せて、お客様に直接販売できます。' },
      { t: '担当者への相談', b: '査定額に迷ったときは、BUYMOの担当者に確認しながら進められます。' },
    ],
    perks: [
      { t: '研修', b: '査定・商談・手続きを、研修と動画で一から学べます。' },
      { t: '買取案件の配分', b: 'BUYMOに届いた買取の相談を、エリアに応じてご紹介します。' },
      { t: '優先表示', b: 'BUYMO Directで、加盟店の在庫と店舗ページを優先して表示します。' },
      { t: '加盟店バッジ', b: '在庫と店舗ページに「BUYMO加盟店」のバッジが付きます。' },
    ],
    perksNone: null,
    cta: { label: '資料請求・セミナーに申し込む', href: '/fc#apply', note: '加盟の費用・契約の条件は、資料とセミナーでご説明します。' },
    flowHref: '/fc/flow',
  },
} as const;
