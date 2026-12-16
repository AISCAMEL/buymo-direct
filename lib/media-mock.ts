/**
 * 全国車買取比較メディア（media.buymo.me 予定）のモック用データと、ランキングの計算。
 * /mock/media 以下でだけ使う。本番のページには使わない。
 *
 * 方針（景品表示法・ステマ規制を前提にした案。最終判断は要確認）
 * - 順位は下の「基準」から計算する。運営会社（BUYMO）を手で1位に固定しない。
 * - 運営会社の自社サービスには「自社サービス」、費用を受け取る掲載には「PR」を必ず表示する。
 * - 基準の必須項目が確認できていないお店には順位を付けない（「確認中」枠に出す）。
 * - 口コミ・実績・件数などの数字は載せない（実データが無いため）。データはすべてサンプル・仮置き。
 */

/** メディア名は仮名。ここ1か所を変えれば全ページが変わる */
export const MEDIA = {
  name: '車買取比較ラボ',
  provisional: true,
  host: 'media.buymo.me',
  operator: 'BUYMO（運営：合同会社アイズ）',
  tagline: '車を売る前に、買取店の「わかりやすさ」を比べる',
} as const;
export const mediaName = () => `${MEDIA.name}${MEDIA.provisional ? '（仮名）' : ''}`;

/** 3サイトの役割分担 */
export const SITE_ROLES = [
  { host: 'media.buymo.me', name: `${MEDIA.name}（比較メディア）`, items: ['車買取ランキング（全国）', '買取店の比較・詳細', '地域別ランキング', 'ジャンル別の買取ページ'], note: '中立的に比べる場所。運営はBUYMOと明記し、自社サービスには表示を付ける', tone: 'media' },
  { host: 'kaitori.buymo.me', name: 'BUYMO 車買取', items: ['買取LP（無料査定）', 'ジャンル別LP', '買取ブログ', '都道府県ページ'], note: 'BUYMOに売りたい人の入口。査定・チャット・LINEへ', tone: 'kaitori' },
  { host: 'buymo.me', name: 'BUYMO 本体', items: ['無料査定', 'Direct 車両検索', '出品'], note: '個人売買・車両検索・会員機能', tone: 'main' },
] as const;

/* ---------- 基準 ---------- */

export type CriterionKey = 'start' | 'contact' | 'process' | 'cost' | 'business' | 'coverage';
export type Criterion = { key: CriterionKey; label: string; points: number; required?: boolean; how: string; check: string };

/** ランキング基準（配点は仮置き・要確認）。合計100点。すべて公開情報で確認できる「事実」だけを見る */
export const CRITERIA: Criterion[] = [
  { key: 'business', label: '事業者情報の公開', points: 15, required: true, how: '古物商許可番号・所在地・運営会社が公式サイトに載っているか', check: '公式サイトの会社概要・特商法表記を確認' },
  { key: 'start', label: '査定の始めやすさ', points: 20, how: 'ネットで無料査定ができるか／氏名・電話番号なしで目安が分かるか（各10点）', check: '公式サイトの査定フォームを確認' },
  { key: 'contact', label: '相談のしやすさ', points: 15, how: '電話・チャット・LINE などの相談手段（1つ5点・最大15点）', check: '公式サイトの問い合わせ窓口を確認' },
  { key: 'process', label: '手続きの分かりやすさ', points: 15, how: '必要書類・売却までの流れを公開しているか', check: '公式サイトの説明ページを確認' },
  { key: 'cost', label: '費用・キャンセルの明示', points: 20, how: '手数料の有無・キャンセルの条件が書かれているか（各10点）', check: '公式サイト・利用規約を確認' },
  { key: 'coverage', label: '対応エリア・ジャンル', points: 15, how: 'そのページの地域・ジャンルに対応しているか（対応していなければ、そのページには載せない）', check: '公式サイトの対応地域・お店への確認' },
];

/* ---------- お店のデータ ---------- */

/** 'yes'＝確認できた／'no'＝無い／'unknown'＝未確認 */
export type Fact = 'yes' | 'no' | 'unknown';
/** メディアとの関係。表示ラベルを決める（PR表示の考え方） */
export type Relation = 'self' | 'franchise' | 'listing' | 'none';

export type MediaShop = {
  id: string;
  name: string;
  relation: Relation;
  /** 実在のお店ではなく、掲載枠の見本 */
  sample: boolean;
  summary: string;
  prefs: string[]; // 対応する都道府県（'all' は全国）
  genres: string[]; // 対応ジャンル（kaitori-genres の slug）
  facts: {
    business: Fact;
    onlineFree: Fact;
    noPersonalInfo: Fact;
    contacts: { phone: Fact; chat: Fact; line: Fact };
    process: Fact;
    feeStated: Fact;
    cancelStated: Fact;
  };
  /** データの出どころと確認日（公開前に必ず埋める） */
  source: string;
  checkedAt: string | null;
  cta: { satei?: string; chat?: string; line?: string; site?: string };
};

export const RELATION_LABEL: Record<Relation, { label: string; note: string } | null> = {
  self: { label: '自社サービス', note: 'このメディアの運営会社（BUYMO）のサービスです' },
  franchise: { label: 'PR｜BUYMO加盟店', note: 'BUYMOと加盟契約のあるお店です。掲載に費用を受け取る場合があります' },
  listing: { label: 'PR｜BUYMO掲載店', note: 'BUYMOに掲載しているお店です。問い合わせに応じて費用を受け取ります' },
  none: null,
};

const KAITORI = 'https://kaitori.buymo.me';

export const MEDIA_SHOPS: MediaShop[] = [
  {
    id: 'buymo', name: 'BUYMO 車買取', relation: 'self', sample: false,
    summary: 'ネットで7項目を選ぶだけの無料査定。チャット・LINE・電話で相談できます。',
    prefs: ['all'], genres: ['kei', 'minivan', 'suv', 'import', 'jiko', 'shaken-gire', 'tasoukou'],
    facts: { business: 'yes', onlineFree: 'yes', noPersonalInfo: 'yes', contacts: { phone: 'yes', chat: 'yes', line: 'yes' }, process: 'yes', feeStated: 'unknown', cancelStated: 'unknown' },
    source: '仮置き：kaitori.buymo.me の記載から（公開前に担当者が確認）', checkedAt: null,
    cta: { satei: `${KAITORI}/#satei`, chat: `${KAITORI}/#chat`, line: 'https://lin.ee/XgqhlBu' },
  },
  {
    id: 'sample-franchise', name: 'BUYMO加盟店（サンプル）', relation: 'franchise', sample: true,
    summary: '加盟店が増えたときの載り方の見本です。内容はサンプルです。',
    prefs: ['fukushima', 'miyagi'], genres: ['kei', 'minivan', 'jiko'],
    facts: { business: 'yes', onlineFree: 'yes', noPersonalInfo: 'no', contacts: { phone: 'yes', chat: 'no', line: 'yes' }, process: 'yes', feeStated: 'yes', cancelStated: 'unknown' },
    source: 'サンプル（架空のお店）', checkedAt: null, cta: {},
  },
  {
    id: 'sample-listing', name: 'BUYMO掲載店（サンプル）', relation: 'listing', sample: true,
    summary: '掲載店が増えたときの載り方の見本です。内容はサンプルです。',
    prefs: ['fukushima'], genres: ['kei', 'suv', 'tasoukou'],
    facts: { business: 'yes', onlineFree: 'no', noPersonalInfo: 'no', contacts: { phone: 'yes', chat: 'no', line: 'no' }, process: 'yes', feeStated: 'yes', cancelStated: 'yes' },
    source: 'サンプル（架空のお店）', checkedAt: null, cta: {},
  },
  {
    id: 'sample-other-a', name: '他社の買取店A（掲載枠のサンプル）', relation: 'none', sample: true,
    summary: 'BUYMOと関係のない他社を載せる枠の見本です。実在のお店ではありません。',
    prefs: ['all'], genres: ['kei', 'minivan', 'suv', 'import'],
    facts: { business: 'yes', onlineFree: 'yes', noPersonalInfo: 'no', contacts: { phone: 'yes', chat: 'yes', line: 'no' }, process: 'yes', feeStated: 'yes', cancelStated: 'yes' },
    source: 'サンプル（架空のお店）', checkedAt: null, cta: {},
  },
  {
    id: 'sample-other-b', name: '他社の買取店B（掲載枠のサンプル）', relation: 'none', sample: true,
    summary: '必須の項目が確認できていないため、順位を付けない例です。',
    prefs: ['all'], genres: ['jiko', 'shaken-gire'],
    facts: { business: 'unknown', onlineFree: 'yes', noPersonalInfo: 'unknown', contacts: { phone: 'yes', chat: 'unknown', line: 'unknown' }, process: 'unknown', feeStated: 'unknown', cancelStated: 'unknown' },
    source: 'サンプル（架空のお店）', checkedAt: null, cta: {},
  },
];

/** ジャンル別ページ（kaitori-genres の slug と同じ） */
export const MEDIA_GENRES: Record<string, { label: string; lead: string; points: string[] }> = {
  kei: {
    label: '軽自動車',
    lead: '軽自動車に対応している買取店を、全国ランキングと同じ基準で並べています。',
    points: [
      '年式・走行距離・グレードは、査定の入力で聞かれることが多い項目です',
      'スライドドアなどの装備や、車検の残りは査定時に伝えておくと話が早く進みます',
      '金額はお店・時期・車の状態で変わります。複数の窓口で確かめる方法もあります',
    ],
  },
  minivan: {
    label: 'ミニバン',
    lead: 'ミニバンに対応している買取店を、全国ランキングと同じ基準で並べています。',
    points: ['乗車人数・装備（両側スライドドアなど）は査定の前に整理しておくと伝えやすくなります', '金額はお店・時期・車の状態で変わります'],
  },
  jiko: {
    label: '事故車',
    lead: '事故車に対応している買取店を、全国ランキングと同じ基準で並べています。',
    points: ['修理歴・損傷の場所は、分かる範囲で正直に伝えるのが前提です', '動かない車は引き取り方法（レッカーなど）を先に確認しましょう'],
  },
};

/** 掲載店・加盟店を追加するときに入れる項目（管理画面の想定） */
export const ADD_FIELDS: { key: string; label: string; required: boolean; note: string }[] = [
  { key: 'name', label: 'お店の名前', required: true, note: '公式サイト・名刺と同じ表記' },
  { key: 'relation', label: 'メディアとの関係', required: true, note: '自社／BUYMO加盟店／BUYMO掲載店／関係なし。PR表示はここから自動で決まる' },
  { key: 'prefs', label: '対応する都道府県', required: true, note: '全国対応は「全国」。地域ページに自動で載る' },
  { key: 'genres', label: '対応ジャンル', required: true, note: '軽自動車・事故車など。ジャンルページに自動で載る' },
  { key: 'facts', label: '基準の項目（あり／なし／未確認）', required: true, note: '公式サイトで確認できたものだけ「あり」' },
  { key: 'source', label: '確認した出どころ（URL）と確認日', required: true, note: '確認日から一定期間で再確認（期間は要確認）' },
  { key: 'cta', label: '問い合わせ先', required: false, note: 'BUYMOの窓口で受けるか、お店に直接つなぐかは要確認' },
];

export const PREFS: Record<string, string> = { fukushima: '福島県', miyagi: '宮城県', ibaraki: '茨城県' };

/* ---------- 計算 ---------- */

const y = (f: Fact) => (f === 'yes' ? 1 : 0);

export function scoreBreakdown(s: MediaShop): { key: CriterionKey; label: string; got: number; max: number; unknown: boolean }[] {
  const f = s.facts;
  const c = (k: CriterionKey) => CRITERIA.find((x) => x.key === k)!;
  const contactYes = y(f.contacts.phone) + y(f.contacts.chat) + y(f.contacts.line);
  return [
    { key: 'business', label: c('business').label, got: y(f.business) * 15, max: 15, unknown: f.business === 'unknown' },
    { key: 'start', label: c('start').label, got: (y(f.onlineFree) + y(f.noPersonalInfo)) * 10, max: 20, unknown: [f.onlineFree, f.noPersonalInfo].includes('unknown') },
    { key: 'contact', label: c('contact').label, got: Math.min(15, contactYes * 5), max: 15, unknown: Object.values(f.contacts).includes('unknown') },
    { key: 'process', label: c('process').label, got: y(f.process) * 15, max: 15, unknown: f.process === 'unknown' },
    { key: 'cost', label: c('cost').label, got: (y(f.feeStated) + y(f.cancelStated)) * 10, max: 20, unknown: [f.feeStated, f.cancelStated].includes('unknown') },
    { key: 'coverage', label: c('coverage').label, got: 15, max: 15, unknown: false }, // 対応外のお店は一覧に出さないので、出ているお店は満点
  ];
}

export const totalScore = (s: MediaShop) => scoreBreakdown(s).reduce((a, b) => a + b.got, 0);
/** 必須項目（事業者情報）が「確認できた」お店だけ順位を付ける */
export const isRankable = (s: MediaShop) => CRITERIA.filter((c) => c.required).every((c) => (c.key === 'business' ? s.facts.business === 'yes' : true));

export type Ranked = { shop: MediaShop; score: number; rank: number | null };

/**
 * 地域・ジャンルで絞り込み、基準の点数で並べる。同点は同順位（並びは名前順）。
 * 必須項目が未確認のお店は rank=null（「確認中」）で末尾に置く。
 */
export function rankShops(opts: { pref?: string; genre?: string } = {}, shops: MediaShop[] = MEDIA_SHOPS): Ranked[] {
  const hit = shops.filter((s) => (!opts.pref || s.prefs.includes('all') || s.prefs.includes(opts.pref)) && (!opts.genre || s.genres.includes(opts.genre)));
  const ok = hit.filter(isRankable).map((shop) => ({ shop, score: totalScore(shop) })).sort((a, b) => b.score - a.score || a.shop.name.localeCompare(b.shop.name, 'ja'));
  const out: Ranked[] = [];
  ok.forEach((r, i) => out.push({ ...r, rank: i > 0 && ok[i - 1].score === r.score ? out[i - 1].rank : i + 1 }));
  for (const shop of hit.filter((s) => !isRankable(s))) out.push({ shop, score: totalScore(shop), rank: null });
  return out;
}

export const shopById = (id: string) => MEDIA_SHOPS.find((s) => s.id === id) ?? null;

/** 判断に迷う表現（モック上で「要確認」と出す） */
export const NEEDS_REVIEW = [
  '自社サービス（BUYMO）をランキングに含めるか、ランキングの外に「運営会社のサービス」として分けて出すか',
  '「PR」の表示位置・文言（お店の名前のすぐ横に出す案）。加盟店を「PR」とするかの最終判断',
  '配点（合計100点の割り振り）と、確認日から何か月で再確認するか',
  '「おすすめ」「人気」などの言葉は使わない案。使う場合は根拠の示し方',
  '他社を載せる場合の掲載許諾と、掲載内容の確認方法',
] as const;
