// バイモFC（車買取FC加盟店募集）LP — 本番用HTML（https://buymo.me/lp/fc）。
// 確認用モック（ブランチ claude/gracious-mayer-1ptnn4 の /mock/buymo-fc）で確定した内容をそのまま本番用に整えたもの。
// route.ts から単体のHTMLとして返す（サイト共通のレイアウトは通さない。既存LP /lp/kaitori・/lp/haisha と同じ単体ページの扱い）。
//
// 読み手：未経験の方・副業で始めたい方・新しいビジネスに挑戦したい方・中古車販売等の事業者の方（未経験者も事業者も対象）。
// 構成（PASONA）：各セクションに data-pasona を付けている（ページ上には構成名を出さない）。
//   FV（対象・店舗/在庫を持たない形を明示）
//   → problem   ：こんなお悩み
//   → affinity  ：その不安は当然／一人で抱えない形／こんな方に向いています
//   → solution  ：特長6つ → 初めてでも安心の2本柱（査定・契約） → 5つの機能 → 集客の2つの入口（本部専用の査定案件・外部の広告案件） → 仕事内容と流れ（本部と加盟者の分担）
//   → offer     ：費用・加盟条件（確定表記のみ）と、資料請求・相談で確認できること → 加盟プレゼント特典
//   → narrowing ：はじめる前に確認していただきたいこと（審査・エリア・受付状況）
//   → action    ：開業までのステップ → FAQ → CTAバナー → フォーム
// 注意：
// - 他サービスの説明、根拠のない数字・実績・口コミ・収益例・期限や残り枠、「無料」などは入れない（禁止語は tests/lp-fc.test.ts で確認）。
// - 料金は確定条件のみ。加盟時の費用は合計110万円（税込）＝加盟金55万円＋研修費22万円＋開業サポート費23万円＋保証金10万円。ほかに車を買い取る資金300万〜500万円。
// - 1台の計算例（CALC）は指定の2例だけ。出品料・成約手数料の金額は計算例の中だけに書き、率は書かない。月額の内訳はシステム料のみ。
// - 査定は「専用システムで相場を検索 → 本部と一緒に値決め」。相場どおりの売却や価格・収益は約束しない。
// - 契約は「システムで入力・確認 → 電子契約 → AIの活用で手間を減らす」。電子契約サービスは未選定のため名前を出さない。AIは補助で、最終確認は人が行う。
// - 集客・案件・収益は保証しない。配分の条件・対象エリア・費用の扱い、外部の広告案件の内容・条件は資料請求・相談で確認する旨を書く。
// - 方法1は「本部専用の査定案件」、方法2は「外部の広告案件」。方法2を本部が運用・用意する広告として書かない。
// - 加盟プレゼント特典は5つ。内容・数量・時期・条件は書かず、資料請求・相談で確認する旨を書く。
// - フォームは /lp/fc/apply に送る（既存のFC加盟店申込の受付 app/join/actions.ts submitLead に source=fc-lp で接続）。
// - 画像は自社の既存素材（/brand・/images・/hero-seminar.jpg）と、このLP用の素材（/lp/fc）だけを使う。

const ICONS: Record<string, string> = {
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C9 3 12 8 12 8s3-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  mobile: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>',
  learn: '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
  board: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  down: '<path d="M12 5v14M5 12l7 7 7-7"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8M16 17H8M10 9H8"/>',
  bubble: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M8 10h.01M16 10h.01M12 10h.01M8 14h.01M16 14h.01M12 14h.01"/>',
  store: '<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M3 9c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3"/><path d="M10 20v-5h4v5"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  minus: '<path d="M5 12h14"/>',
  car: '<path d="M3 16v-3l2-5a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 8l2 5v3a1 1 0 0 1-1 1h-1M5 17H4a1 1 0 0 1-1-1M9 17h6M3 13h18"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
  wallet: '<path d="M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-4a2 2 0 0 0 0 4h4v2a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6"/>',
  out: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>',
  megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  compass: '<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36z"/>',
  map: '<path d="M1 6v16l7-4 8 4 7-4V2l-7 4-8-4z"/><path d="M8 2v16M16 6v16"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
};

function ic(name: string, cls = 'ic'): string {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ''}</svg>`;
}

// ── FV ──────────────────────────────────────────────────────
const TARGETS = ['未経験の方', '副業で始めたい方', '新しいビジネスに挑戦したい方', '中古車販売等の事業者の方'];
const FV_POINTS = [
  { icon: 'store', t: '店舗・在庫を持たない形' },
  { icon: 'mobile', t: 'スマホと車で動ける' },
  { icon: 'megaphone', t: '集客の入口は2つ' },
];

// ── お悩み ────────────────────────────────────────────────────
const WORRIES = [
  { icon: 'compass', t: '副業や新しいビジネスに挑戦したいが、何から始めればいいか分からない' },
  { icon: 'car', t: '車の知識や、査定の経験がない' },
  { icon: 'store', t: '店舗や在庫に、大きな資金はかけられない' },
  { icon: 'users', t: 'お客さんを、どう集めればいいか<span class="ib">分からない</span>' },
  { icon: 'search', t: '査定価格の判断に、自信がない' },
  { icon: 'file', t: '契約や書類の手続きが、難しそう' },
];

// ── 共感：一人で抱えると → バイモFCでは ───────────────────────────
const ALONE = [
  { a: '集客', bad: 'どこで、どうお客さんを集めるかを一から考える', good: '本部専用の査定案件と、外部の広告案件。2つの入口を使える' },
  { a: '査定', bad: '価格の判断基準がなく、毎回手探りになる', good: '専用システムで相場を検索し、<span class="ib">本部と一緒に値決めする</span>' },
  { a: '契約', bad: '契約書や書類を一から用意し、手続きを一人で進める', good: 'システムで入力・確認し、電子契約で手続きする（AIの活用で手間を減らす）' },
  { a: '資金', bad: '買取資金を、すべて自分で用意する', good: '必要な場合は、本部が買取資金を<span class="ib">立て替える（審査あり）</span>' },
  { a: '売り先', bad: '買い取った車をどこで売るかを自分で探す', good: '本部が用意する売り先（オークション出品の代行など）へつなぐ' },
];
const FOR_YOU = [
  '車買取の経験はないが、手順を学びながら始めたい方',
  '本業と並行して、副業として始めたい方',
  '新しいビジネスに挑戦したい方',
  '店舗や在庫を持たずに始めたい方',
  '費用と条件を資料で確かめてから判断したい方',
];

// ── 特長 ─────────────────────────────────────────────────────
const FEATURES = [
  { icon: 'store', t: '店舗・在庫を持たずに<span class="ib">始められる形</span>', b: '店舗を構えて在庫を並べる形ではありません。買い取った車は、本部が用意する売り先へつなぎます。' },
  { icon: 'mobile', t: 'スマホと車があれば動ける', b: '受付・写真撮影・案件の管理はスマホで。お客さまのもとへは車で伺います。開業に必要な準備は資料でご案内します。' },
  { icon: 'search', t: '査定は、相場を見て<span class="ib">本部と一緒に値決め</span>', b: '専用の査定システムで相場を検索して根拠を確かめ、金額は本部と一緒に決めます。加盟者が一人で価格を決める形ではありません。' },
  { icon: 'file', t: '契約は、システムと電子契約で', b: 'システム上で必要事項を入力・確認し、電子契約で手続きします。AIの活用で、入力や確認の手間を減らします。' },
  { icon: 'megaphone', t: '集客の入口は2つ', b: '本部専用の査定案件と、外部の広告案件からの問い合わせ。2つの入口から、査定・相談の接点づくりを目指します。' },
  { icon: 'layers', t: '5つの機能と、<span class="ib">研修・本部サポート</span>', b: '査定・契約・入金・在庫・再販／出口の5つを仕組みとしてつなぎ、加盟専用LINEの教育と本部研修で手順を学べます。迷ったときは本部に相談できます。' },
];

// ── 5つの機能 ─────────────────────────────────────────────────
const FUNCS = [
  { icon: 'search', t: '査定', fc: '車両情報と写真を専用システムに入力し、相場を検索して根拠を確かめる。本部と一緒に値決めし、お客さまに説明する', hq: '相場を検索できる査定システムと査定の手順。本部が内容を確認し、加盟者と一緒に値決め' },
  { icon: 'file', t: '契約', fc: 'システムで必要事項を入力・確認し、お客さまに内容を説明して手続きする', hq: '契約を管理するシステムと電子契約の手続き。AIの活用で入力・確認の手間を減らし、進み具合も分かる' },
  { icon: 'wallet', t: '入金', fc: '代金のやり取りの確認と記録', hq: '入出金を記録・確認する会計管理。必要な場合の買取資金の立て替え（審査あり）' },
  { icon: 'car', t: '在庫', fc: '買い取った車の状態と、引き渡しまでの管理', hq: '買い取った車の情報を一か所で管理する仕組み' },
  { icon: 'out', t: '再販／出口', fc: '売り先への引き渡しの手配', hq: '本部が用意する売り先（オークション出品の代行など）' },
];
const TOOLS = [
  { icon: 'search', t: '相場の検索' },
  { icon: 'chat', t: 'チャット査定' },
  { icon: 'camera', t: '写真撮影フロー' },
  { icon: 'phone', t: 'AI電話受付' },
  { icon: 'file', t: '電子契約' },
  { icon: 'board', t: '案件・契約・口コミ・会計の管理' },
  { icon: 'bubble', t: '加盟専用LINE教育' },
];

// ── 仕事内容と流れ ─────────────────────────────────────────────
const WORK = [
  { who: 'fc', t: '案件を受け取る', b: '本部専用の査定案件や、外部の広告案件からの問い合わせを受け取ります。届く件数・時期はお約束できません。' },
  { who: 'fc', t: '連絡・聞き取り', b: 'お客さまに連絡し、車種・年式・走行距離・状態をうかがいます。' },
  { who: 'fc', t: '写真の確認', b: '写真撮影フローで、決まったカットを順番に確認します。' },
  { who: 'fc', t: '査定・説明', b: '専用システムで相場を検索して根拠を確かめ、本部と一緒に値決めしてから、金額の考え方をお客さまに説明します。' },
  { who: 'fc', t: '契約', b: 'ご納得いただけた場合に、システムで必要事項を入力・確認し、電子契約で手続きします。進み具合はシステムで分かります。' },
  { who: 'hq', t: '本部が買取資金を立て替え', b: '資金が必要な場合は、本部が買取資金を立て替えます（審査・利用条件あり）。' },
  { who: 'hq', t: '再販', b: '買い取った車を、本部が用意する売り先へつなぎます。' },
];
const SPLIT = [
  { a: '集客', hq: '本部専用の査定案件の受付と、案件のお渡し', fc: 'お渡しされた案件と、外部の広告案件からの問い合わせ・査定のご希望への対応' },
  { a: '査定・契約', hq: '査定システム（相場の検索）と査定の手順、加盟者と一緒の値決め、契約の管理システムと電子契約の手続き、迷ったときの相談', fc: '車両情報・写真の入力、お客さまへの説明、契約の入力・確認と手続き' },
  { a: '資金・再販', hq: '必要な場合の買取資金の立て替え（審査あり）、売り先の用意', fc: '売り先への引き渡しの手配' },
  { a: '管理・教育', hq: '案件・契約・会計の管理システム、加盟専用LINE教育と研修の提供', fc: '日々の記録と確認、研修の受講' },
];

// ── 料金（確定表記のみ） ────────────────────────────────────────
const PRICE_ROWS: { item: string; amount: string; tax: string; note: string; cls?: string }[] = [
  { item: '加盟金', amount: '550,000円', tax: '税込', note: '税別500,000円。お支払い方法などの詳細は、資料請求・相談時にご案内します。' },
  { item: '研修費', amount: '220,000円', tax: '税込', note: '税別200,000円。福島本社での3日間の研修・1名分です。' },
  { item: '開業サポート費', amount: '230,000円', tax: '税込', note: '開業の準備を本部がサポートするための費用です。詳細は資料請求・相談時にご案内します。' },
  { item: '保証金', amount: '100,000円', tax: '税込', note: '取り扱いの詳細は、資料・契約内容でご確認いただけます。' },
  { item: '加盟時の合計', amount: '1,100,000円', tax: '税込', note: '加盟金・研修費・開業サポート費・保証金の合計です。', cls: 'total' },
  { item: '車を買い取る資金', amount: '300万〜500万円', tax: '—', note: '加盟時の合計とは別に必要です。', cls: 'fund' },
  { item: '月額', amount: '55,000円', tax: '税別', note: 'システム料22,000円を含む' },
  { item: '出品料・成約手数料', amount: '別途', tax: '—', note: '1台ごとにかかります。金額の例は下の計算例をご覧ください。詳細は資料請求・相談時にご案内' },
];

// ── 1台の計算例（粗利＝落札額−買取額−会場手数料・陸送費／手元＝粗利−成約・出品手数料） ─────────
const CALC = [
  { t: '軽・コンパクト', buy: 700_000, sell: 820_000, cost: 20_000, deal: 5_500, list: 11_000 },
  { t: 'ミニバン・SUV', buy: 1_500_000, sell: 1_720_000, cost: 20_000, deal: 11_000, list: 11_000 },
];
const INCLUDED = ['チャット査定・写真撮影フロー・AI電話受付', '案件・契約・口コミ・会計の管理', '加盟専用LINE教育・本部研修', '本部専用の査定案件のお渡し（条件は資料で確認）', '迷ったときの本部への相談'];
const SEPARATE = ['出品料・成約手数料（1台ごと。金額の例は計算例に記載）', '車を買い取る資金 300万〜500万円'];
const CONFIRM = [
  '本部専用の査定案件の配分の条件・対象エリア・費用の扱い',
  '外部の広告案件の内容・条件・対象エリア・費用の扱い',
  '副業として始める場合の進め方',
  '査定で使うシステムと、本部との値決めの進め方',
  '電子契約の手続きの流れと、利用するサービス',
  '買取資金の立て替えの審査・利用条件',
  '出品料・成約手数料の金額と発生条件',
  '保証金の取り扱い・お支払い方法',
  '研修・開業サポートの詳しい内容',
  '開業までに必要な準備・体制',
  '加盟プレゼント特典の詳しい内容や条件',
];

// ── 加盟プレゼント特典（Offer の直後） ─────────────────────────────────
// 内容・数量・範囲・時期・対象は書かない。詳しい内容や条件は資料請求・相談で確認する旨を書く。
// 画像は文字・ロゴを含まない生成イメージ。名称・説明は HTML 側に書く。
const PERKS = [
  { img: 'perk-hp', t: '紹介HP制作', alt: 'ノートパソコンとスマホに表示された紹介ページの画面（イメージ）', b: 'お客さまに、あなたのことを知ってもらうための紹介ページ。開業時の準備のひとつです。' },
  { img: 'perk-meishi', t: '名刺制作', alt: '青と黄色のデザインの名刺（イメージ）', b: 'お客さまとの最初のあいさつに使う名刺。開業時から渡せるように準備できます。' },
  { img: 'perk-hanso', t: '販促ツール', alt: 'チラシ・スタンド看板・ステッカーなどの販促ツール（イメージ）', b: 'お客さまに知ってもらうためのツール。開業時の案内づくりに使えます。' },
  { img: 'perk-uniform', t: 'ユニフォーム', alt: '紺色のポロシャツとキャップ（イメージ）', b: '査定やお客さま対応のときに着るユニフォーム。身だしなみの準備がそろいます。' },
  { img: 'perk-satei', t: '査定グッズ', alt: 'チェックシート・タブレット・ライト・メジャーなどの査定グッズ（イメージ）', b: '車の状態を確かめるときに使う道具。査定の準備をそろえる助けになります。' },
];

// ── はじめる前に（対象を絞る） ─────────────────────────────────────
const BEFORE = [
  { icon: 'shield', t: '加盟には審査があります', b: '事業者情報や必要書類を確認します。審査の結果、ご希望に沿えない場合があります。' },
  { icon: 'map', t: '対応エリア・受付状況の<span class="ib">確認が必要です</span>', b: 'ご希望のエリアで受付できるかどうかは、エリアや時期によって異なります。資料請求・相談の際にご確認ください。' },
  { icon: 'clock', t: 'お客さま対応の時間が必要です', b: '連絡・査定・説明・契約は加盟者が担います。副業の場合も、対応できる時間帯を確保していただく必要があります。' },
  { icon: 'learn', t: '学ぶ時間が必要です', b: '研修で手順を学び、実際の対応を重ねて身につけていきます。最初からすべてを知っている必要はありませんが、学ぶ時間は必要です。' },
  { icon: 'alert', t: '集客・案件・収益の<span class="ib">保証はありません</span>', b: '集客の2つの入口は接点づくりを目指すもので、集客や案件の獲得、件数・時期・収益をお約束するものではありません。' },
];
const FIT_NO = [
  '加盟すれば集客や案件・収益が約束される、と考えている方',
  'お客さまへの連絡・査定の説明・契約手続きを、自分では担いたくない方',
  '研修や手順を使わず、すべて自己流で進めたい方',
  '費用や条件を確かめずに、すぐに始めたい方',
];

// ── 開業までのステップ ─────────────────────────────────────────
const STEPS = [
  { t: '資料請求・相談', b: 'このページのフォームからお申し込みください。資料請求・相談は、加盟の申し込みではありません。' },
  { t: '審査', b: '事業者情報や必要書類、ご希望のエリア・受付状況を確認します。' },
  { t: '契約', b: '契約内容・費用・保証金の取り扱いをご確認のうえ、加盟契約を締結します。' },
  { t: '準備', b: '加盟専用LINEの教育と本部研修で手順を学び、管理システムや受付の設定を行います。' },
  { t: '開始', b: '案件の受付を開始します。開始後も、迷ったときは本部に相談できます。' },
];

const FAQ = [
  { q: '車の知識や査定の経験がなくても始められますか？', a: '加盟専用LINEでの教育と本部研修で、査定・受付・契約の手順を学べる体制を用意しています。迷ったときは本部に相談できます。査定の金額は本部と一緒に決め、契約はシステムと電子契約で進めるため、一人で抱え込まずに進められます。ただし、お客さまへの連絡や説明は加盟者が担うため、学ぶ時間の確保が必要です。加盟の可否は審査のうえでご案内します。' },
  { q: '査定の金額は、自分一人で決めるのですか？', a: 'いいえ。車両情報と写真を専用の査定システムに入力して相場を検索し、根拠を確かめたうえで、金額は本部と一緒に決めます。お客さまへの説明は加盟者が行います。相場は金額の考え方を確かめるための目安で、その金額での買取・売却や、価格・収益をお約束するものではありません。' },
  { q: '契約の手続きは難しくありませんか？', a: '契約まわりはシステム上で進めます。画面の項目に沿って必要事項を入力・確認し、電子契約で手続きします。AIの活用で入力や確認の手間を減らしますが、AIが判断を下すものではなく、内容の最終確認は加盟者と本部が行います。利用する電子契約サービスや手続きの詳細は、資料請求・相談の際にご案内します。' },
  { q: 'すでに中古車販売などの事業をしていても加盟できますか？', a: 'はい。未経験の方も、中古車販売等の事業者の方も対象です。加盟の可否は、事業の内容やご希望のエリアをうかがったうえで、審査のうえご案内します。' },
  { q: '副業として始められますか？', a: '本業と並行して検討される方もご相談いただけます。副業として始める場合の進め方は、対応できる時間帯やエリアをうかがったうえで、資料請求・相談の際にご案内します。お客さまへの連絡・査定・契約は加盟者が担うため、そのための時間の確保が必要です。' },
  { q: '店舗や在庫は必要ですか？', a: '店舗を構えて在庫を並べる形ではなく、買い取った車は本部が用意する売り先（オークション出品の代行など）へつなぐ形です。開業に必要な準備・体制は、資料と個別説明でご案内します。' },
  { q: '集客の入口は、どうなっていますか？', a: '入口は2つです。1つは本部専用の査定案件、もう1つは外部の広告案件で、広告を見た方からの問い合わせ・査定のご希望を、加盟者への相談・査定につなげます。どちらも接点づくりを目指すもので、集客や案件の獲得、件数・時期・収益をお約束するものではありません。配分の条件・対象エリア・費用の扱い、外部の広告案件の内容・条件は、資料請求・相談でご確認ください。' },
  { q: '加盟するときに、いくら必要ですか？', a: '加盟金55万円・研修費22万円（福島本社で3日間・1名分）・開業サポート費23万円・保証金10万円で、合計110万円（税込）です。これとは別に、車を買い取る資金として300万〜500万円が必要です。月額と、1台ごとの出品料・成約手数料は別途かかります。' },
  { q: '買取資金はどうするのですか？', a: '車を買い取る資金として、300万〜500万円が必要です。資金が足りない場合は、本部が買取資金を立て替える仕組みがあります。審査と利用条件があり、立て替えた場合の手数料の扱いを含めて、資料請求・相談の際にご案内します。' },
  { q: '料金表以外にかかる費用はありますか？', a: '出品料・成約手数料が1台ごとに別途かかります。金額の例は、費用の欄の計算例をご覧ください。詳細は資料請求・ご相談の際にご案内します。開業に必要な準備・体制についても、資料と個別説明でご案内します。' },
  { q: '月額55,000円（税別）には何が含まれますか？', a: '月額にはシステム料22,000円が含まれます。月額の詳細は資料請求・ご相談の際にご案内します。' },
  { q: '保証金はどのような扱いになりますか？', a: '保証金は100,000円（税込）です。取り扱いの詳細は、資料と契約内容でご確認いただけます。' },
  { q: '審査はありますか？', a: 'はい。事業者情報や必要書類を確認する加盟審査があります。ご希望のエリアや受付状況によっては、ご希望に沿えない場合があります。' },
  { q: '開業までどれくらいかかりますか？', a: '審査・契約・研修・準備の進み具合によって異なります。目安は個別相談でご案内します。' },
  { q: '加盟プレゼント特典には、何がありますか？', a: '紹介HP制作・名刺制作・販促ツール・ユニフォーム・査定グッズの5つです。開業時の準備がそろうように用意しています。詳しい内容や条件は、資料請求・相談でご確認ください。' },
];

const css = `
:root{
  --blue:#00225d;--blue2:#0b3a8c;--blue3:#1450b8;--bluebg:#eef3fc;--blueline:#bcd0f5;
  --yellow:#ffc629;--yellow2:#f2b705;--ybg:#fff6d6;--yline:#f5d56b;
  --ink:#0f1b33;--muted:#55617a;--line:#e2e8f2;--bg:#f6f8fc;--red:#c0362c;
  --shadow:0 10px 30px rgba(0,34,93,.08);
}
*{box-sizing:border-box}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;font-family:"Noto Sans JP",system-ui,-apple-system,"Hiragino Sans","Yu Gothic",sans-serif;color:var(--ink);background:#fff;font-size:16px;line-height:1.85;letter-spacing:.02em;padding-bottom:84px}
@media(min-width:900px){body{padding-bottom:0}}
img{max-width:100%}
a{color:var(--blue3)}
h1,h2,h3,h4{line-height:1.45;margin:0}
.wrap{max-width:1120px;margin:0 auto;padding:0 20px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.ib{display:inline-block}
.ic{width:20px;height:20px;flex:none}


/* ヘッダー */
.hd{position:sticky;top:0;z-index:40;background:rgba(255,255,255,.96);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.hd .wrap{display:flex;align-items:center;gap:14px;height:62px}
.brand{display:inline-flex;align-items:center;gap:8px;text-decoration:none}
.brand img{display:block;height:30px;width:auto}
.brand .fc{font-weight:900;font-size:13px;letter-spacing:.12em;color:var(--blue);background:var(--yellow);border-radius:6px;padding:2px 8px;line-height:1.5}
.nav{display:none;margin-left:auto;gap:18px}
.nav a{color:var(--blue);text-decoration:none;font-size:14px;font-weight:700}
.nav a:hover{color:var(--blue3)}
.hd-cta{margin-left:auto;display:flex;gap:8px}
@media(min-width:1080px){.nav{display:flex}.hd-cta{margin-left:6px}}

/* ボタン */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border-radius:14px;font-weight:900;text-decoration:none;border:0;cursor:pointer;font-family:inherit;line-height:1.3;transition:transform .15s,background .15s}
.btn:hover{transform:translateY(-1px)}
.btn-y{background:var(--yellow);color:var(--blue);box-shadow:0 6px 16px rgba(242,183,5,.32)}
.btn-y:hover{background:#ffd04d}
.btn-b{background:var(--blue3);color:#fff}
.btn-b:hover{background:var(--blue2)}
.btn-o{background:#fff;color:var(--blue);border:2px solid var(--blue)}
.btn-o:hover{background:var(--bluebg)}
.btn-ow{background:transparent;color:#fff;border:2px solid rgba(255,255,255,.6)}
.btn-ow:hover{background:rgba(255,255,255,.1)}
.btn-sm{font-size:13px;padding:9px 14px;border-radius:10px}
.btn-sm.btn-o{padding:7px 12px}
.btn-lg{font-size:17px;padding:17px 26px}
.hd .btn-o{display:none}
@media(min-width:560px){.hd .btn-o{display:inline-flex}}
.cta-row{display:flex;flex-wrap:wrap;gap:10px}
.cta-row .btn{flex:1 1 220px}
@media(min-width:560px){.cta-row .btn{flex:0 0 auto}}

/* FV */
.hero{position:relative;overflow:hidden;background:linear-gradient(180deg,#f3f7ff 0%,#ffffff 70%)}
.hero:before{content:"";position:absolute;z-index:0;pointer-events:none;right:-130px;top:-150px;width:240px;height:240px;border-radius:50%;background:radial-gradient(circle,rgba(255,198,41,.22),rgba(255,198,41,0) 65%)}
@media(min-width:960px){.hero:before{right:-180px;top:-200px;width:620px;height:620px;background:radial-gradient(circle,rgba(255,198,41,.28),rgba(255,198,41,0) 65%)}}
.hero .wrap{position:relative;z-index:1;display:grid;gap:26px;padding-top:28px;padding-bottom:56px}
.hero .wrap > *{min-width:0}
@media(min-width:960px){.hero .wrap{grid-template-columns:1.05fr .95fr;gap:44px;align-items:center;padding-top:64px;padding-bottom:80px}}
.eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:900;letter-spacing:.1em;color:var(--blue3);margin-bottom:12px}
.eyebrow:before{content:"";width:22px;height:2px;background:var(--blue3)}
.targets{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;margin:0 0 14px;padding:0;list-style:none}
.targets .lb{font-size:13px;font-weight:900;color:var(--muted);margin-right:2px}
.targets li.t{font-size:14px;font-weight:900;color:var(--blue);background:var(--ybg);border:1.5px solid var(--yline);border-radius:999px;padding:3px 12px}
.hero h1{font-size:clamp(28px,7.2vw,46px);font-weight:900;color:var(--blue);letter-spacing:.01em;text-wrap:balance}
@media(min-width:960px){.hero h1{font-size:clamp(36px,3.5vw,46px)}}
.hero h1 em{font-style:normal;background:linear-gradient(transparent 62%,var(--yellow) 62%)}
.hero .lead{margin:16px 0 0;font-size:clamp(15px,2vw,17px);color:var(--muted)}
.fvp{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:20px 0 22px;padding:0;list-style:none}
.fvp li{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 6px;box-shadow:var(--shadow);font-size:13px;font-weight:900;color:var(--blue);line-height:1.45}
.fvp .ic{width:26px;height:26px;color:var(--blue3)}
@media(max-width:559px){.fvp{grid-template-columns:1fr;gap:6px}.fvp li{flex-direction:row;justify-content:flex-start;text-align:left;padding:10px 14px;font-size:14.5px}.fvp .ic{width:22px;height:22px}}
@media(min-width:560px){.fvp li{font-size:14px}}
.fvsafe{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;margin:0 0 18px;padding:10px 14px;background:var(--bluebg);border:1px solid var(--blueline);border-radius:14px;font-size:14px;line-height:1.6;color:var(--blue)}
.fvsafe b{display:inline-flex;align-items:center;gap:6px;font-weight:900}
.fvsafe b .ic{width:18px;height:18px;color:var(--blue3)}
.fvsafe span{font-weight:700;display:inline-flex;align-items:center;gap:4px}
.fvsafe span .ic{width:15px;height:15px;color:var(--yellow2)}
.fvsafe a{font-weight:700;font-size:13px}
.fvperk{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;margin:0 0 18px;padding:10px 14px;background:var(--ybg);border:1px solid var(--yline);border-radius:14px;font-size:14px;line-height:1.6}
.fvperk b{display:inline-flex;align-items:center;gap:6px;font-weight:900;color:#5a4200}
.fvperk b .ic{width:18px;height:18px;color:var(--yellow2)}
.fvperk span{font-weight:700}
.fvperk a{font-weight:700;font-size:13px}
.fvprice{margin:14px 0 0;font-size:13px;color:var(--muted);line-height:1.7}
.fvprice b{color:var(--blue)}
.hero-photo{position:relative;margin:0}
.hero-photo img{display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:cover;border-radius:24px;box-shadow:0 24px 50px rgba(0,34,93,.18)}
.hero-photo .tags{position:absolute;left:14px;bottom:14px;display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0;list-style:none}
.hero-photo .tags li{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:900;background:var(--blue);color:#fff;border-radius:999px;padding:5px 12px}
.hero-photo .tags .ic{width:15px;height:15px;color:var(--yellow)}
.credit{position:absolute;right:12px;top:12px;font-size:12px;color:#fff;background:rgba(0,26,71,.62);border-radius:999px;padding:3px 10px;line-height:1.5}
@media(max-width:959px){.hero-photo img{aspect-ratio:16/10}}

/* セクション共通 */
.sec{padding:72px 0}
@media(min-width:900px){.sec{padding:100px 0}}
.sec.alt{background:var(--bg)}
.sec.dark{background:linear-gradient(160deg,var(--blue) 0%,#0a3a8a 100%);color:#fff}
.sh{max-width:780px;margin:0 0 36px}
.sh.center{margin-left:auto;margin-right:auto;text-align:center}
.kicker{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:900;letter-spacing:.1em;color:var(--blue3);margin-bottom:10px}
.kicker:before{content:"";width:8px;height:8px;border-radius:2px;background:var(--yellow2)}
.dark .kicker{color:var(--yellow)}
.sh h2{font-size:clamp(24px,4.6vw,36px);font-weight:900;color:var(--blue);margin:0 0 14px;text-wrap:balance}
.dark .sh h2{color:#fff}
.sh p{margin:0;color:var(--muted);font-size:clamp(15px,2vw,17px)}
.dark .sh p{color:rgba(255,255,255,.82)}
.note{font-size:13px;color:var(--muted);margin-top:14px;line-height:1.75}
.dark .note{color:rgba(255,255,255,.75)}
.ban{margin:0 0 28px}
.ban img,.band img{display:block;width:100%;height:auto;border-radius:22px;box-shadow:var(--shadow);background:var(--bluebg)}
.ban figcaption{font-size:12.5px;color:var(--muted);margin-top:8px;text-align:right}
.band{margin:0 0 28px}

/* お悩み */
.worries{display:grid;gap:12px;max-width:980px;margin:0 auto;padding:0;list-style:none}
@media(min-width:700px){.worries{grid-template-columns:repeat(2,1fr)}}
@media(min-width:1000px){.worries{grid-template-columns:repeat(6,1fr)}.worries li{grid-column:span 2}}
.worries li{display:flex;gap:14px;align-items:center;background:#fff;border:1px solid var(--line);border-radius:16px;padding:16px 18px;box-shadow:var(--shadow);font-weight:700;font-size:15.5px;line-height:1.65}
.worries .wi{flex:none;width:46px;height:46px;border-radius:50%;background:var(--bluebg);color:var(--blue3);display:grid;place-items:center}
.worries .wi .ic{width:22px;height:22px}
.bridge{display:flex;flex-direction:column;align-items:center;gap:6px;margin:34px auto 0;text-align:center;color:var(--blue);font-weight:900;font-size:clamp(17px,2.6vw,21px)}
.bridge .ic{width:28px;height:28px;color:var(--yellow2)}

/* 共感 */
.emp{display:grid;gap:28px;align-items:center}
.emp > *{min-width:0}
@media(min-width:960px){.emp{grid-template-columns:1.05fr .95fr;gap:48px}}
.emp .sh{margin-bottom:0}
.emp .sh p + p{margin-top:12px}
.photo{position:relative;margin:0}
.photo img{display:block;width:100%;height:auto;aspect-ratio:16/10;object-fit:cover;border-radius:22px;box-shadow:var(--shadow)}
.alone{margin-top:40px;display:grid;gap:10px}
.alone .hdr{display:none}
.arow{display:grid;gap:8px;background:#fff;border:1px solid var(--line);border-radius:16px;padding:14px}
.arow .a{font-weight:900;color:var(--blue);font-size:15px}
.arow .bad,.arow .good{display:flex;gap:10px;align-items:flex-start;border-radius:12px;padding:10px 12px;font-size:14.5px;line-height:1.65}
.arow .bad{background:#f3f4f7;color:var(--muted)}
.arow .good{background:var(--bluebg);color:var(--blue);font-weight:700}
.arow .bad .ic{color:#8a93a6;margin-top:2px;width:18px;height:18px}
.arow .good .ic{color:var(--blue3);margin-top:2px;width:18px;height:18px}
.arow .to{display:none}
@media(min-width:860px){
  .alone .hdr{display:grid;grid-template-columns:120px 1fr 36px 1fr;gap:12px;padding:0 14px;font-size:13px;font-weight:900;color:var(--muted)}
  .arow{grid-template-columns:120px 1fr 36px 1fr;gap:12px;align-items:center}
  .arow .to{display:grid;place-items:center;color:var(--yellow2)}
}
.foryou{margin-top:28px;background:var(--ybg);border:1.5px solid var(--yline);border-radius:20px;padding:20px 18px}
@media(min-width:600px){.foryou{padding:24px 28px}}
.foryou h3{font-size:clamp(18px,2.4vw,21px);font-weight:900;color:var(--blue);margin-bottom:12px;display:flex;align-items:center;gap:8px}
.foryou ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}
@media(min-width:860px){.foryou ul{grid-template-columns:1fr 1fr;gap:8px 24px}}
.foryou li{display:flex;gap:10px;align-items:flex-start;font-weight:700;font-size:15px;line-height:1.65}
.foryou li .ic{color:var(--blue3);width:20px;height:20px;margin-top:2px}

/* 特長 */
.feats{display:grid;gap:14px}
@media(min-width:760px){.feats{grid-template-columns:repeat(2,1fr)}}
@media(min-width:1060px){.feats{grid-template-columns:repeat(6,1fr)}.feat{grid-column:span 2}}
.feat{position:relative;background:#fff;border:1px solid var(--line);border-radius:20px;padding:22px 20px;box-shadow:var(--shadow)}
.feat .no{position:absolute;right:16px;top:14px;font-size:13px;font-weight:900;color:var(--blue);background:var(--yellow);border-radius:8px;padding:1px 8px;letter-spacing:.06em}
.feat .fi{width:52px;height:52px;border-radius:14px;background:var(--bluebg);color:var(--blue3);display:grid;place-items:center;margin-bottom:12px}
.feat .fi .ic{width:26px;height:26px}
.feat h3{font-size:18px;font-weight:900;color:var(--blue);margin-bottom:6px;padding-right:40px}
.feat p{margin:0;color:var(--muted);font-size:14.5px;line-height:1.75}

/* 初めてでも安心の2本柱 */
.pillars{display:grid;gap:16px}
.pillars > *{min-width:0}
@media(min-width:960px){.pillars{grid-template-columns:1fr 1fr;gap:20px}}
.pillar{position:relative;background:#fff;border:1px solid var(--line);border-top:6px solid var(--blue3);border-radius:20px;padding:20px 18px;box-shadow:var(--shadow);display:flex;flex-direction:column}
.pillar.ct{border-top-color:var(--yellow)}
@media(min-width:600px){.pillar{padding:26px 26px 22px}}
.pl-h{display:flex;gap:14px;align-items:flex-start;margin-bottom:12px}
.pl-ic{flex:none;width:52px;height:52px;border-radius:14px;display:grid;place-items:center;background:var(--bluebg);color:var(--blue3)}
.pl-ic .ic{width:26px;height:26px}
.pillar.ct .pl-ic{background:var(--ybg);color:#8a6400}
.pl-no{display:inline-block;font-size:12.5px;font-weight:900;letter-spacing:.06em;color:var(--blue3);background:var(--bluebg);border-radius:6px;padding:1px 8px;margin-bottom:4px}
.pillar.ct .pl-no{color:#6b4f00;background:var(--ybg)}
.pillar h3{font-size:clamp(19px,2.4vw,22px);font-weight:900;color:var(--blue);text-wrap:balance}
.pl-lead{margin:0 0 16px;font-size:15px;color:var(--muted);line-height:1.75}
.pl-flow{list-style:none;margin:0;padding:0;display:grid;gap:12px}
.pl-flow li{position:relative;display:grid;grid-template-columns:40px 1fr;gap:12px;align-items:start;border-radius:14px;padding:10px 12px;background:var(--bg)}
.pl-flow li > *{min-width:0}
.pl-flow li:not(:last-child):after{content:"";position:absolute;left:30px;bottom:-11px;width:10px;height:10px;border-right:2.5px solid var(--blue3);border-bottom:2.5px solid var(--blue3);transform:rotate(45deg);z-index:1}
.pillar.ct .pl-flow li:not(:last-child):after{border-color:var(--yellow2)}
.pl-flow .pn{width:40px;height:40px;border-radius:12px;background:var(--blue3);color:#fff;display:grid;place-items:center;font-weight:900;font-size:16px}
.pillar.ct .pl-flow .pn{background:var(--yellow);color:var(--blue)}
.pl-flow strong{display:block;font-size:15.5px;line-height:1.55;color:var(--blue)}
.pl-flow small{display:block;font-size:13.5px;color:var(--muted);line-height:1.65;margin-top:2px}
.pl-flow li.key{background:var(--ybg);border:2px solid var(--yline)}
.pl-flow li.key .pn{background:var(--blue);color:var(--yellow)}
.pl-flow .tag{display:inline-block;font-style:normal;font-size:12.5px;font-weight:900;color:var(--blue);background:var(--yellow);border-radius:999px;padding:1px 10px;margin-top:6px}
.pl-st{display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px;margin-top:8px;font-size:12.5px;color:var(--muted)}
.pl-st i{font-style:normal;font-weight:700;color:var(--blue);background:#fff;border:1px solid var(--line);border-radius:999px;padding:1px 9px}
.pl-st .ic{width:14px;height:14px;color:var(--yellow2)}
.pl-key{display:flex;gap:10px;align-items:flex-start;margin:16px 0 0;padding:12px 14px;border-radius:14px;background:var(--blue);color:#fff;font-weight:900;font-size:15px;line-height:1.6}
.pl-key .ic{color:var(--yellow);width:20px;height:20px;margin-top:2px}
.pl-note{margin:10px 0 0;font-size:13px;color:var(--muted);line-height:1.7}

/* 5つの機能 */
.funcs{display:grid;gap:10px}
.frow{display:grid;gap:8px;background:#fff;border:1px solid var(--line);border-radius:16px;padding:16px}
.frow .fn{display:flex;align-items:center;gap:10px;font-weight:900;color:var(--blue);font-size:17px}
.frow .fn span{width:40px;height:40px;border-radius:12px;background:var(--blue3);color:#fff;display:grid;place-items:center;flex:none}
.frow:last-child .fn span{background:var(--yellow);color:var(--blue)}
.frow .fn .ic{width:20px;height:20px}
.frow dl{margin:0;display:grid;gap:8px}
.frow dl div{display:grid;grid-template-columns:auto 1fr;gap:10px;align-items:start;font-size:14.5px;line-height:1.65}
.frow dt{font-size:12px;font-weight:900;border-radius:6px;padding:1px 8px;margin-top:2px;white-space:nowrap}
.frow dt.f{background:var(--blue3);color:#fff}
.frow dt.h{background:var(--ybg);color:#6b4f00;border:1px solid var(--yline)}
.frow dd{margin:0}
.funcs .hdr{display:none}
@media(min-width:860px){
  .funcs .hdr{display:grid;grid-template-columns:200px 1fr 1fr;gap:16px;padding:0 16px;font-size:13px;font-weight:900;color:var(--muted)}
  .frow{grid-template-columns:200px 1fr 1fr;gap:16px;align-items:center}
  .frow dl{display:contents}
  .frow dl div{grid-template-columns:1fr}
  .frow dt{display:none}
}
.tools{display:grid;gap:24px;align-items:center;margin-top:40px;background:var(--bg);border-radius:24px;padding:20px}
.tools > *{min-width:0}
@media(min-width:900px){.tools{grid-template-columns:1.1fr .9fr;gap:36px;padding:28px}}
.tools .ban{margin:0}
.tools h3{font-size:clamp(19px,2.6vw,24px);font-weight:900;color:var(--blue);margin-bottom:8px}
.tools p{margin:0 0 14px;color:var(--muted);font-size:15px}
.tools ul{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.tools li{display:inline-flex;align-items:center;gap:6px;font-size:14px;font-weight:700;background:#fff;border:1px solid var(--line);border-radius:999px;padding:5px 12px;color:var(--blue)}
.tools li .ic{width:16px;height:16px;color:var(--blue3)}

/* 集客の方法 */
.lms{display:grid;gap:16px}
.lms > *{min-width:0}
@media(min-width:900px){.lms{grid-template-columns:1fr 1fr;gap:20px}}
.lm{background:#fff;color:var(--ink);border-radius:20px;padding:20px 18px;box-shadow:0 14px 34px rgba(0,0,0,.22);display:flex;flex-direction:column}
@media(min-width:600px){.lm{padding:24px}}
.lm-h{display:flex;gap:14px;align-items:flex-start;margin-bottom:14px}
.lm-ic{flex:none;width:48px;height:48px;border-radius:14px;display:grid;place-items:center;background:var(--bluebg);color:var(--blue3)}
.lm-ic .ic{width:24px;height:24px}
.lm.ad .lm-ic{background:var(--ybg);color:#8a6400}
.lm-no{display:inline-block;font-size:12px;font-weight:900;letter-spacing:.08em;color:var(--blue3);background:var(--bluebg);border-radius:6px;padding:1px 8px;margin-bottom:4px}
.lm.ad .lm-no{color:#6b4f00;background:var(--ybg)}
.lm h3{font-size:clamp(19px,2.4vw,22px);font-weight:900;color:var(--blue);text-wrap:balance}
.lm-lead{margin:0 0 16px;font-size:15px;color:var(--muted);line-height:1.75}
.lm-flow{list-style:none;margin:0;padding:0;display:grid}
.lm-flow li{position:relative;display:grid;grid-template-columns:92px 1fr;gap:12px;align-items:start;padding:0 0 18px}
.lm-flow li:last-child{padding-bottom:0}
.lm-flow li:not(:last-child):after{content:"";position:absolute;left:45px;top:30px;bottom:4px;width:2px;background:repeating-linear-gradient(var(--line) 0 6px,transparent 6px 10px)}
.lm-flow .k{position:relative;z-index:1;display:block;text-align:center;font-size:12.5px;font-weight:900;letter-spacing:.04em;border-radius:999px;padding:4px 0;line-height:1.5}
.lm-flow .k.pt{background:var(--ybg);color:#6b4f00;border:1px solid var(--yline)}
.lm-flow .k.hq{background:var(--blue);color:var(--yellow)}
.lm-flow .k.fc{background:var(--blue3);color:#fff}
.lm-flow .k.ex{background:#fff;color:#6b4f00;border:1px dashed var(--yellow2)}
.lm-flow .k.go{background:var(--bluebg);color:var(--blue3);border:1px solid var(--blueline)}
.lm-flow strong{display:block;font-size:15px;line-height:1.55}
.lm-flow small{display:block;font-size:13.5px;color:var(--muted);line-height:1.65;margin-top:2px}
.lm-chk{margin-top:18px;border-top:1px dashed var(--line);padding-top:14px}
.lm-chk b{display:flex;align-items:center;gap:6px;font-size:13px}
.lm-chk b .ic{width:16px;height:16px;color:var(--blue3)}
.lm-chk ul{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:6px}
.lm-chk li{font-size:13px;font-weight:700;background:var(--bg);border:1px solid var(--line);border-radius:999px;padding:2px 12px}

/* 仕事内容と流れ */
.work{list-style:none;margin:0;padding:0;display:grid;gap:22px 12px;counter-reset:w}
@media(min-width:700px){.work{grid-template-columns:repeat(2,1fr)}}
@media(min-width:1060px){.work{grid-template-columns:repeat(4,1fr)}}
.work li{counter-increment:w;position:relative;background:#fff;border:1px solid var(--line);border-radius:18px;padding:18px 16px 16px;box-shadow:var(--shadow)}
.work li:before{content:counter(w);position:absolute;left:16px;top:-14px;width:30px;height:30px;border-radius:50%;background:var(--blue3);color:#fff;display:grid;place-items:center;font-weight:900;font-size:14px;box-shadow:0 0 0 4px var(--bg)}
.work li.hq:before{background:var(--yellow);color:var(--blue)}
.work .who{display:inline-block;font-size:12px;font-weight:900;border-radius:6px;padding:1px 8px;margin:6px 0}
.work li.fc .who{background:var(--bluebg);color:var(--blue3)}
.work li.hq .who{background:var(--ybg);color:#6b4f00;border:1px solid var(--yline)}
.work h3{font-size:16.5px;font-weight:900;color:var(--blue);margin-bottom:4px}
.work p{margin:0;font-size:14px;color:var(--muted);line-height:1.7}
.work-legend{display:flex;flex-wrap:wrap;gap:8px 18px;margin:16px 0 0;font-size:13px;color:var(--muted)}
.work-legend span{display:inline-flex;align-items:center;gap:6px}
.work-legend i{width:12px;height:12px;border-radius:50%;display:inline-block}
.duo{display:grid;gap:14px;margin-top:32px}
@media(min-width:760px){.duo{grid-template-columns:1fr 1fr;gap:20px}}
.duo figure{position:relative;margin:0;border-radius:20px;overflow:hidden;box-shadow:var(--shadow)}
.duo img{display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:cover}
.duo figcaption{position:absolute;inset:auto 0 0 0;padding:28px 16px 12px;background:linear-gradient(180deg,rgba(0,26,71,0),rgba(0,26,71,.85));color:#fff;display:flex;justify-content:space-between;align-items:flex-end;gap:10px}
.duo figcaption b{font-size:15px}
.duo figcaption span{font-size:12px;opacity:.9;white-space:nowrap}
.sub-h{display:flex;align-items:center;gap:8px;font-size:clamp(19px,2.6vw,24px);font-weight:900;color:var(--blue);margin:56px 0 16px}
.sub-h .ic{color:var(--blue3)}
.split{border:1px solid var(--line);border-radius:16px;overflow:hidden;background:#fff}
.srow{display:grid;grid-template-columns:1fr;border-top:1px solid var(--line)}
.srow:first-child{border-top:0}
.srow > div{padding:12px 16px;font-size:14.5px;line-height:1.7}
.srow .a{font-weight:900;color:var(--blue);background:var(--bg);padding-bottom:8px}
.srow > div[data-h]:before{content:attr(data-h);display:block;font-size:12px;font-weight:900;color:var(--muted);margin-bottom:2px}
.srow.head{display:none}
@media(min-width:860px){
  .srow{grid-template-columns:140px 1fr 1fr}
  .srow > div{border-left:1px solid var(--line);padding:14px 18px}
  .srow > div:first-child{border-left:0}
  .srow > div[data-h]:before{display:none}
  .srow .a{display:flex;align-items:center;padding-bottom:14px}
  .srow.head{display:grid;background:var(--blue)}
  .srow.head > div{color:#fff;font-weight:900;font-size:13px;display:flex;align-items:center;gap:6px;background:transparent}
  .srow.head .ic{width:16px;height:16px;color:var(--yellow)}
}

/* CTA帯（中間） */
.perks{list-style:none;margin:0;padding:0;display:grid;gap:14px}
.perk{display:grid;grid-template-columns:128px 1fr;gap:14px;align-items:center;background:#fff;border:1px solid var(--line);border-radius:18px;padding:12px;box-shadow:var(--shadow)}
.perk figure{position:relative;margin:0}
.perk img{display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:cover;border-radius:12px;background:var(--bluebg)}
.img-note{position:absolute;left:6px;bottom:6px;font-size:12px;font-weight:700;line-height:1.4;color:var(--muted);background:rgba(255,255,255,.9);border-radius:6px;padding:0 6px}
.perk-no{display:inline-block;font-size:12px;font-weight:900;letter-spacing:.06em;color:var(--blue);background:var(--yellow);border-radius:6px;padding:1px 8px;margin-bottom:4px}
.perk h3{font-size:17px;font-weight:900;color:var(--blue);margin:0 0 4px}
.perk p{margin:0;font-size:14px;color:var(--muted);line-height:1.7}
@media(min-width:640px){.perks{grid-template-columns:repeat(2,1fr)}.perk{grid-template-columns:1fr;align-items:start;padding:14px}}
@media(min-width:900px){.perks{grid-template-columns:repeat(6,1fr)}.perk{grid-column:span 2}.perk:nth-child(4){grid-column:2/span 2}}
@media(min-width:1100px){.perks{grid-template-columns:repeat(5,1fr)}.perk,.perk:nth-child(4){grid-column:auto}}
.note.center{text-align:center}
.ctaband{background:var(--blue);color:#fff;padding:36px 0}
.ctaband .wrap{display:grid;gap:16px;align-items:center}
.ctaband .wrap > *{min-width:0}
@media(min-width:900px){.ctaband .wrap{grid-template-columns:1fr auto;gap:32px}}
.ctaband h2{font-size:clamp(19px,2.8vw,24px);font-weight:900;text-wrap:balance}
.ctaband p{margin:4px 0 0;font-size:14px;color:rgba(255,255,255,.82)}

/* 料金 */
.ptable{border:1px solid var(--line);border-radius:16px;overflow:hidden;background:#fff;box-shadow:var(--shadow)}
.prow{display:grid;grid-template-columns:1fr auto;gap:4px 12px;padding:16px;border-top:1px solid var(--line);align-items:baseline}
.prow:first-child{border-top:0}
.prow .it{font-weight:900;font-size:16px;color:var(--blue)}
.prow .am{font-size:clamp(22px,6vw,28px);font-weight:900;text-align:right;font-feature-settings:"tnum";white-space:nowrap;line-height:1.3;color:var(--blue)}
.prow .am small{font-size:13px;font-weight:900;color:var(--blue3);background:var(--bluebg);border-radius:6px;padding:1px 7px;margin-left:6px;vertical-align:4px}
.prow .tx{display:none}
.prow .nt{grid-column:1 / -1;font-size:14px;color:var(--muted);line-height:1.7}
.prow.sep{background:#fffcf2}
.prow.sep .am{color:#6b4f00;font-size:20px}
.prow.head{display:none}
@media(min-width:860px){
  .prow{grid-template-columns:200px 190px 90px 1fr;gap:16px;padding:16px 20px;align-items:center}
  .prow .am{text-align:left;font-size:26px}
  .prow .am small{display:none}
  .prow .tx{display:block;font-weight:900;color:var(--blue3)}
  .prow .nt{grid-column:auto;font-size:15px}
  .prow.head{display:grid;background:var(--blue);padding:11px 20px}
  .prow.head > div{font-size:13px;font-weight:900;color:#fff}
}
.prow.total{background:var(--bluebg);border-top:2px solid var(--blue3)}
.prow.fund .am{font-size:20px}
.calc-f{margin:0 0 14px;font-size:14.5px;line-height:1.9}
.calc-f b{color:var(--blue)}
.calcs{display:grid;gap:14px}
@media(min-width:760px){.calcs{grid-template-columns:1fr 1fr}}
.calc{background:#fff;border:1px solid var(--line);border-radius:16px;padding:16px 18px;box-shadow:var(--shadow)}
.calc h4{margin:0 0 6px;font-size:17px;font-weight:900;color:var(--blue)}
.calc dl{margin:0}
.calc dl > div{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:9px 0;border-top:1px solid var(--line);font-size:14.5px}
.calc dt small{display:block;font-size:12px;color:var(--muted)}
.calc dd{margin:0;font-weight:700;white-space:nowrap;font-feature-settings:"tnum"}
.calc .sum{font-weight:900;color:var(--blue)}
.calc .net{border-top:2px solid var(--blue3);font-weight:900;color:var(--blue)}
.calc .net dd{font-size:22px;font-weight:900}
.incl{display:grid;gap:12px;margin-top:16px}
@media(min-width:860px){.incl{grid-template-columns:1fr 1fr}}
.ibox{background:#fff;border:1px solid var(--line);border-radius:16px;padding:16px 18px}
.ibox h3{font-size:16px;font-weight:900;color:var(--blue);margin-bottom:10px;display:flex;align-items:center;gap:8px}
.ibox h3 i{width:10px;height:10px;border-radius:3px;display:inline-block;flex:none}
.ibox ul{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.ibox li{display:flex;gap:8px;align-items:flex-start;font-size:14.5px;line-height:1.6}
.ibox li .ic{width:17px;height:17px;margin-top:3px}
.ibox.in li .ic{color:var(--blue3)}
.ibox.sep{border-style:dashed;border-color:var(--yline)}
.ibox.sep li .ic{color:#8a6500}
.ibox.cf{border:2px solid var(--blueline);background:var(--bluebg)}
.ibox.cf li .ic{color:var(--blue3)}
.ibox.cf ul{gap:8px}
@media(min-width:860px){.ibox.cf{grid-column:1 / -1}.ibox.cf ul{grid-template-columns:1fr 1fr;gap:8px 24px}}
.pnotes{margin:16px 0 0;padding-left:1.2em;color:var(--muted);font-size:13px;line-height:1.8}

/* はじめる前に */
.before{display:grid;gap:12px;margin:0;padding:0;list-style:none}
@media(min-width:760px){.before{grid-template-columns:repeat(2,1fr)}}
@media(min-width:1060px){.before{grid-template-columns:repeat(6,1fr)}.before li{grid-column:span 2}.before li:nth-child(4){grid-column:2 / span 2}}
.before li{background:#fff;border:1px solid var(--line);border-radius:18px;padding:18px;box-shadow:var(--shadow)}
.before h3{display:flex;align-items:center;gap:10px;font-size:16.5px;font-weight:900;color:var(--blue);margin-bottom:6px}
.before h3 .bi{width:38px;height:38px;border-radius:12px;background:var(--bluebg);color:var(--blue3);display:grid;place-items:center;flex:none}
.before li:last-child h3 .bi{background:var(--ybg);color:#8a6500}
.before p{margin:0;font-size:14.5px;color:var(--muted);line-height:1.75}
.notfit{display:grid;gap:20px;align-items:center;margin-top:28px}
.notfit > *{min-width:0}
@media(min-width:900px){.notfit{grid-template-columns:.9fr 1.1fr;gap:32px}}
.nbox{background:#fff;border:1px solid var(--line);border-radius:20px;padding:20px 18px}
@media(min-width:600px){.nbox{padding:24px 26px}}
.nbox h3{font-size:18px;font-weight:900;color:var(--blue);margin-bottom:10px;display:flex;align-items:center;gap:8px}
.nbox h3 .ic{color:#8a93a6}
.nbox ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.nbox li{display:flex;gap:10px;align-items:flex-start;font-size:15px;line-height:1.65}
.nbox li .ic{color:#8a93a6;width:18px;height:18px;margin-top:3px}
.nbox p{margin:14px 0 0;font-size:14px;color:var(--muted)}

/* 開業までのステップ */
.steps{list-style:none;margin:0;padding:0;display:grid;gap:12px;counter-reset:s}
@media(min-width:960px){.steps{grid-template-columns:repeat(5,1fr)}}
.steps li{counter-increment:s;display:grid;align-content:start;grid-template-columns:44px 1fr;gap:12px;align-items:start;background:#fff;border:1px solid var(--line);border-radius:18px;padding:16px}
.steps li > *{min-width:0}
@media(min-width:960px){.steps li{grid-template-columns:1fr;padding:18px 16px}}
.steps li:before{content:counter(s);width:44px;height:44px;border-radius:12px;background:var(--blue3);color:#fff;display:grid;place-items:center;font-weight:900;font-size:18px}
.steps li:last-child:before{background:var(--yellow);color:var(--blue)}
.steps h3{font-size:16.5px;font-weight:900;color:var(--blue);margin-bottom:4px}
.steps p{margin:0;font-size:14px;color:var(--muted);line-height:1.7}

/* FAQ */
.faq{max-width:860px;margin:0 auto;display:grid;gap:10px}
.faq details{background:#fff;border:1px solid var(--line);border-radius:16px;overflow:hidden}
.faq summary{list-style:none;cursor:pointer;display:flex;gap:12px;align-items:flex-start;padding:18px;font-weight:900;font-size:16px;line-height:1.6;color:var(--blue)}
.faq summary::-webkit-details-marker{display:none}
.faq summary:before{content:"Q";flex:none;width:28px;height:28px;border-radius:8px;background:var(--blue3);color:#fff;display:grid;place-items:center;font-size:14px}
.faq summary:after{content:"";flex:none;margin-left:auto;width:10px;height:10px;border-right:2.5px solid var(--muted);border-bottom:2.5px solid var(--muted);transform:rotate(45deg);margin-top:7px;transition:transform .2s}
.faq details[open] summary:after{transform:rotate(-135deg);margin-top:12px}
.faq .a{display:flex;gap:12px;padding:0 18px 18px;color:var(--muted);font-size:15px}
.faq .a:before{content:"A";flex:none;width:28px;height:28px;border-radius:8px;background:var(--yellow);color:var(--blue);display:grid;place-items:center;font-weight:900;font-size:14px}

/* CTAバナー（フォーム直前） */
.ctaban{position:relative;overflow:hidden;background:var(--blue);color:#fff}
.ctaban .bg{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover}
.ctaban .wrap{position:relative;z-index:1;padding-top:28px;padding-bottom:52px}
.ctaban .k{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:900;letter-spacing:.1em;color:var(--yellow)}
.ctaban h2{font-size:clamp(24px,4.4vw,36px);font-weight:900;margin:8px 0 10px;text-wrap:balance}
.ctaban p{margin:0 0 22px;color:rgba(255,255,255,.85)}
@media(min-width:900px){
  .ctaban .bg{position:absolute;inset:0;height:100%;aspect-ratio:auto}
  .ctaban:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,26,71,.94) 0%,rgba(0,26,71,.78) 48%,rgba(0,26,71,.15) 100%)}
  .ctaban .wrap{padding-top:96px;padding-bottom:96px}
  .ctaban .in{max-width:560px}
  .ctaban .credit{z-index:2}
}

/* フォーム */
.ctabox{display:grid;gap:32px}
.ctabox > *{min-width:0}
@media(min-width:960px){.ctabox{grid-template-columns:.95fr 1.05fr;gap:48px;align-items:start}}
.ctabox .sh{margin-bottom:20px}
.flow{list-style:none;padding:0;display:grid;counter-reset:f;margin:0}
.flow li{counter-increment:f;position:relative;padding:0 0 16px 52px}
.flow li:last-child{padding-bottom:0}
.flow li:before{content:counter(f);position:absolute;left:0;top:0;width:36px;height:36px;border-radius:50%;background:rgba(255,198,41,.16);color:var(--yellow);border:1.5px solid rgba(255,198,41,.7);font-weight:900;display:grid;place-items:center;font-size:15px}
.flow h3{font-size:16px;font-weight:900;margin-bottom:2px}
.flow p{margin:0;font-size:14px;color:rgba(255,255,255,.8);line-height:1.7}
.form{background:#fff;color:var(--ink);border-radius:22px;padding:22px 18px;box-shadow:0 30px 70px rgba(0,0,0,.3)}
@media(min-width:600px){.form{padding:30px 28px}}
.seg{display:grid;grid-template-columns:1fr 1fr;gap:6px;background:var(--bg);border-radius:14px;padding:5px;margin-bottom:18px}
.seg label{position:relative}
.seg input{position:absolute;opacity:0;inset:0}
.seg span{display:flex;align-items:center;justify-content:center;gap:6px;border-radius:10px;padding:11px 6px;font-weight:900;font-size:14.5px;color:var(--muted);cursor:pointer;text-align:center}
.seg span .ic{width:18px;height:18px}
.seg input:checked + span{background:#fff;color:var(--blue3);box-shadow:0 2px 8px rgba(0,34,93,.12)}
.seg input:focus-visible + span{outline:2px solid var(--blue3)}
.fg{display:grid;gap:14px}
@media(min-width:600px){.fg.two{grid-template-columns:1fr 1fr}}
.fld label{display:block;font-size:14px;font-weight:900;margin-bottom:6px}
.fld label .rq{font-size:12px;background:var(--red);color:#fff;border-radius:4px;padding:0 6px;margin-left:6px;vertical-align:1px}
.fld input,.fld select,.fld textarea{width:100%;font-family:inherit;font-size:16px;border:1.5px solid #c8d3e6;border-radius:12px;padding:12px 14px;background:#fff;color:var(--ink)}
.fld textarea{min-height:96px;resize:vertical}
.fld input:focus,.fld select:focus,.fld textarea:focus{outline:none;border-color:var(--blue3);box-shadow:0 0 0 3px rgba(20,80,184,.15)}
[hidden]{display:none!important}
.formnote{display:flex;gap:10px;align-items:flex-start;background:var(--bluebg);border:1px solid var(--blueline);color:var(--blue);border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.65;margin-bottom:16px}
.formnote .ic{width:18px;height:18px;margin-top:2px;color:var(--blue3)}
.consent{display:flex;gap:10px;align-items:flex-start;margin-top:16px;font-size:14px;line-height:1.6;cursor:pointer}
.consent input{width:20px;height:20px;margin:1px 0 0;flex:none;accent-color:var(--blue3)}
.consent a{font-weight:700}
.hp{position:absolute!important;left:-9999px;width:1px;height:1px;overflow:hidden}
.form-msg{margin:14px 0 0;padding:10px 12px;border-radius:10px;background:#fdecea;color:#9b1c13;font-size:14px;font-weight:700;line-height:1.6}
.form .submit[disabled]{opacity:.6;cursor:wait}
.done{text-align:center;padding:12px 4px}
.done .big{width:60px;height:60px;border-radius:50%;background:var(--bluebg);color:var(--blue3);display:grid;place-items:center;margin:0 auto 12px}
.done .big .ic{width:30px;height:30px}
.done h3{margin:0 0 8px;font-size:20px;color:var(--blue)}
.done p{margin:0;color:var(--muted);font-size:14.5px;line-height:1.8}
.form .submit{width:100%;margin-top:18px}
.form .tiny{font-size:12px;color:var(--muted);margin:10px 0 0;text-align:center}

/* 追従CTA（スマホ） */
.sticky{position:fixed;left:0;right:0;bottom:0;z-index:50;background:rgba(255,255,255,.96);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border-top:1px solid var(--line);padding:10px 12px calc(10px + env(safe-area-inset-bottom));display:grid;grid-template-columns:1fr 1fr;gap:8px;transform:translateY(110%);transition:transform .25s}
.sticky.show{transform:none}
.sticky .btn{font-size:15px;padding:14px 8px;border-radius:12px}
.sticky .btn .ic{width:18px;height:18px}
@media(min-width:900px){.sticky{display:none}}

/* フッター */
.ft-site{background:#001a47;color:rgba(255,255,255,.75);font-size:13px;padding:36px 0 40px}
.ft-site .wrap{display:grid;gap:14px}
.ft-site .brand img{height:26px}
.ft-site p{margin:0;line-height:1.8}
.ft-links{display:flex;flex-wrap:wrap;gap:6px 18px}
.ft-links a{color:rgba(255,255,255,.85);text-decoration:underline;text-underline-offset:3px}
.ft-site .copy{font-size:12px;color:rgba(255,255,255,.55)}

/* モーダル */

/* 表示アニメ */
.rv{opacity:0;transform:translateY(14px);transition:opacity .6s ease,transform .6s ease}
.rv.in{opacity:1;transform:none}
@media(prefers-reduced-motion:reduce){.rv{opacity:1;transform:none;transition:none}html{scroll-behavior:auto}}
`;

// ── 部品の組み立て ─────────────────────────────────────────────
const li = (arr: string[], icon: string) => arr.map((t) => `<li>${ic(icon)}<span>${t}</span></li>`).join('');

// 資料請求・相談の CTA（FV・中間・末尾で繰り返す）
const cta = (dark = false) =>
  `<div class="cta-row"><a class="btn btn-y btn-lg" href="#apply" data-kind="doc">${ic('file')}資料を請求する</a><a class="btn ${dark ? 'btn-ow' : 'btn-o'} btn-lg" href="#apply" data-kind="consult">${ic('users')}個別相談をする</a></div>`;

const targets = `<li class="lb">こんな方へ</li>` + TARGETS.map((t) => `<li class="t">${t}</li>`).join('');
const perkCards = PERKS.map((k, i) => `<li class="perk rv"><figure><img src="/lp/fc/perks/${k.img}.webp" alt="${k.alt}" width="800" height="600" loading="lazy" decoding="async"><span class="img-note">イメージ</span></figure><div class="perk-b"><span class="perk-no">特典 ${i + 1}</span><h3>${k.t}</h3><p>${k.b}</p></div></li>`).join('');
const fvPoints = FV_POINTS.map((p) => `<li>${ic(p.icon)}<span>${p.t}</span></li>`).join('');
const worries = WORRIES.map((w) => `<li class="rv"><span class="wi">${ic(w.icon)}</span><span>${w.t}</span></li>`).join('');
const alone =
  '<div class="hdr" aria-hidden="true"><div>領域</div><div>一人で抱えると</div><div></div><div>バイモFCでは</div></div>' +
  ALONE.map(
    (a) =>
      `<div class="arow rv"><div class="a">${a.a}</div><div class="bad">${ic('minus')}<span>${a.bad}</span></div><div class="to">${ic('arrow')}</div><div class="good">${ic('check')}<span>${a.good}</span></div></div>`,
  ).join('');
const feats = FEATURES.map(
  (f, i) =>
    `<article class="feat rv"><span class="no">0${i + 1}</span><span class="fi">${ic(f.icon)}</span><h3>${f.t}</h3><p>${f.b}</p></article>`,
).join('');
const funcs =
  '<div class="hdr" aria-hidden="true"><div>機能</div><div>加盟者がすること</div><div>本部・仕組みが用意するもの</div></div>' +
  FUNCS.map(
    (f) =>
      `<div class="frow rv"><div class="fn"><span>${ic(f.icon)}</span>${f.t}</div><dl><div><dt class="f">加盟者</dt><dd>${f.fc}</dd></div><div><dt class="h">本部・仕組み</dt><dd>${f.hq}</dd></div></dl></div>`,
  ).join('');
const tools = TOOLS.map((t) => `<li>${ic(t.icon)}${t.t}</li>`).join('');
const work = WORK.map(
  (w) => `<li class="${w.who} rv"><span class="who">${w.who === 'hq' ? '本部' : '加盟者'}</span><h3>${w.t}</h3><p>${w.b}</p></li>`,
).join('');
const split =
  `<div class="srow head"><div class="a">領域</div><div>${ic('building')}本部が担うこと</div><div>${ic('user')}加盟者が担うこと</div></div>` +
  SPLIT.map((s) => `<div class="srow"><div class="a">${s.a}</div><div data-h="本部">${s.hq}</div><div data-h="加盟者">${s.fc}</div></div>`).join('');
const priceRows =
  '<div class="prow head" aria-hidden="true"><div>項目</div><div>金額</div><div>税区分</div><div>含まれるもの・備考</div></div>' +
  PRICE_ROWS.map((p) => {
    const sep = p.amount === '別途';
    const badge = sep || p.tax === '—' ? '' : `<small>${p.tax}</small>`;
    return `<div class="prow${sep ? ' sep' : ''}${p.cls ? ` ${p.cls}` : ''}"><div class="it">${p.item}</div><div class="am">${p.amount}${badge}</div><div class="tx">${p.tax}</div><div class="nt">${p.note}</div></div>`;
  }).join('');
const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`;
const calc = CALC.map((c) => {
  const gross = c.sell - c.buy - c.cost;
  const fee = c.deal + c.list;
  return `<article class="calc rv"><h4>${c.t}</h4><dl>` +
    `<div><dt>落札額</dt><dd>${yen(c.sell)}</dd></div>` +
    `<div><dt>買取額</dt><dd>−${yen(c.buy)}</dd></div>` +
    `<div><dt>会場手数料・陸送費</dt><dd>−${yen(c.cost)}</dd></div>` +
    `<div class="sum"><dt>粗利</dt><dd>${yen(gross)}</dd></div>` +
    `<div><dt>成約・出品手数料（税込）<small>成約${yen(c.deal)}＋出品${yen(c.list)}</small></dt><dd>−${yen(fee)}</dd></div>` +
    `<div class="net"><dt>手元に残る額</dt><dd>${yen(gross - fee)}</dd></div>` +
    `</dl></article>`;
}).join('');
const before = BEFORE.map((b) => `<li class="rv"><h3><span class="bi">${ic(b.icon)}</span><span>${b.t}</span></h3><p>${b.b}</p></li>`).join('');
const steps = STEPS.map((s) => `<li class="rv"><div><h3>${s.t}</h3><p>${s.b}</p></div></li>`).join('');
const flow = STEPS.map((s) => `<li><h3>${s.t}</h3><p>${s.b}</p></li>`).join('');
const faq = FAQ.map(
  (f, i) => `<details${i === 0 ? ' open' : ''}><summary>${f.q}</summary><div class="a"><div>${f.a}</div></div></details>`,
).join('');

const script = `
(function(){
  // 表示アニメ
  var els=document.querySelectorAll('.rv');
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}});},{rootMargin:'0px 0px -8% 0px'});
    els.forEach(function(el){io.observe(el);});
  }else{els.forEach(function(el){el.classList.add('in');});}

  // 追従CTA：FVを過ぎたら表示、フォーム表示中は隠す
  var sticky=document.getElementById('sticky');
  var hero=document.getElementById('top');
  var apply=document.getElementById('apply');
  function upd(){
    var h=hero.getBoundingClientRect().bottom;
    var a=apply.getBoundingClientRect();
    var inForm=a.top<window.innerHeight*0.85 && a.bottom>0;
    sticky.classList.toggle('show', h<0 && !inForm);
  }
  window.addEventListener('scroll',upd,{passive:true});
  window.addEventListener('resize',upd);
  upd();

  // 申込種別の切り替え（各ボタンから）
  function setKind(k){
    var r=document.querySelector('input[name="kind"][value="'+k+'"]');
    if(r){r.checked=true;}
    var t=document.getElementById('submitLabel');
    if(t){t.textContent=(k==='consult')?'個別相談を申し込む':'資料を請求する';}
  }
  document.querySelectorAll('[data-kind]').forEach(function(a){
    a.addEventListener('click',function(){setKind(a.getAttribute('data-kind'));});
  });
  document.querySelectorAll('input[name="kind"]').forEach(function(r){
    r.addEventListener('change',function(){setKind(r.value);});
  });

  // 送信：/lp/fc/apply に送る（JavaScriptが使えない場合は通常のフォーム送信）
  var form=document.getElementById('leadForm');
  var msg=document.getElementById('formMsg');
  var btn=document.getElementById('leadSubmit');
  var body=document.getElementById('formBody');
  var done=document.getElementById('formDone');
  var note=document.getElementById('formNote');
  function showMsg(t){msg.textContent=t;msg.hidden=false;}
  function showDone(){body.hidden=true;note.hidden=true;done.hidden=false;try{done.focus();}catch(e){}}
  form.addEventListener('submit',function(e){
    if(!window.fetch||!window.FormData){return;}
    e.preventDefault();
    msg.hidden=true;
    if(!form.checkValidity()){
      var bad=form.querySelector(':invalid');
      if(bad&&bad.name==='privacy_consent'){showMsg('プライバシーポリシーへの同意が必要です。');}
      else{showMsg('必須項目（お名前・電話番号・メールアドレス）を正しく入力してください。');}
      if(bad){bad.focus();}
      return;
    }
    btn.disabled=true;
    fetch(form.action,{method:'POST',body:new FormData(form),headers:{'Accept':'application/json'},credentials:'same-origin'})
      .then(function(r){return r.json().catch(function(){return {ok:false};});})
      .then(function(d){
        if(d&&d.ok){showDone();}
        else{showMsg((d&&d.error)||'送信できませんでした。時間をおいて、もう一度お試しください。');}
      })
      .catch(function(){showMsg('送信できませんでした。通信環境をご確認のうえ、もう一度お試しください。');})
      .then(function(){btn.disabled=false;});
  });
  // JavaScriptなしで送信したあとの表示
  var q=location.search;
  if(/[?&]sent=1/.test(q)){showDone();}
  else if(/[?&]error=1/.test(q)){showMsg('送信できませんでした。入力内容をご確認のうえ、もう一度お試しください。');}
})();
`;

export const BUYMO_FC_LP_HTML = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#00225D">
<title>バイモFC 加盟店募集｜未経験・副業からはじめる車買取フランチャイズ｜BUYMO</title>
<meta name="description" content="バイモFCは、スマホと車で動ける車買取フランチャイズです。集客は本部専用の査定案件と外部の広告案件の2つの入口から。査定は本部と一緒に値決めし、契約はシステムと電子契約で進めます。加盟時の費用は加盟金・研修費・開業サポート費・保証金の合計で110万円（税込）、月額55,000円（税別）。資料請求・個別相談はこちら。">
<link rel="canonical" href="https://buymo.me/lp/fc">
<meta property="og:type" content="website">
<meta property="og:site_name" content="BUYMO">
<meta property="og:title" content="バイモFC 加盟店募集｜未経験・副業からはじめる車買取フランチャイズ">
<meta property="og:description" content="バイモFCは、スマホと車で動ける車買取フランチャイズです。集客は本部専用の査定案件と外部の広告案件の2つの入口から。査定は本部と一緒に値決めし、契約はシステムと電子契約で進めます。加盟時の費用は加盟金・研修費・開業サポート費・保証金の合計で110万円（税込）、月額55,000円（税別）。資料請求・個別相談はこちら。">
<meta property="og:url" content="https://buymo.me/lp/fc">
<meta property="og:image" content="https://buymo.me/og-image.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;900&display=swap">
<style>${css}</style>
</head>
<body>

<header class="hd">
  <div class="wrap">
    <a class="brand" href="#top" aria-label="バイモFC トップへ"><img src="/brand/buymo-logo.png" alt="BUYMO" width="58" height="30"><span class="fc">FC</span></a>
    <nav class="nav" aria-label="ページ内">
      <a href="#worries">お悩み</a><a href="#features">特長</a><a href="#leads">集客</a><a href="#work">仕事の流れ</a><a href="#price">費用</a><a href="#before">はじめる前に</a><a href="#faq">よくある質問</a>
    </nav>
    <div class="hd-cta">
      <a class="btn btn-o btn-sm" href="#apply" data-kind="consult">個別相談</a>
      <a class="btn btn-y btn-sm" href="#apply" data-kind="doc">資料請求</a>
    </div>
  </div>
</header>

<main>
<section class="hero" id="top" data-part="fv" aria-labelledby="hero-h">
  <div class="wrap">
    <div class="hero-txt">
      <span class="eyebrow">バイモFC｜車買取フランチャイズ 加盟店募集</span>
      <ul class="targets" aria-label="対象">${targets}</ul>
      <h1 id="hero-h"><span class="ib">未経験・副業から、</span><span class="ib"><em>店舗も在庫も持たずに</em></span><span class="ib">はじめる車買取。</span></h1>
      <p class="lead">バイモFCは、スマホと車があれば動ける形の車買取フランチャイズです。集客は本部専用の査定案件と外部の広告案件の2つの入口から。査定の手順・売り先は本部が用意し、必要な場合は買取資金の立て替え（審査あり）も相談できます。</p>
      <ul class="fvp">${fvPoints}</ul>
      <p class="fvsafe"><b>${ic('shield')}初めてでも安心</b><span class="ib">${ic('check')}査定は本部と一緒に値決め</span><span class="ib">${ic('check')}契約はシステムと電子契約で</span><a href="#anshin">詳しく見る</a></p>
      <p class="fvperk"><b>${ic('gift')}加盟プレゼント特典</b><span>紹介HP・名刺・販促ツール・ユニフォーム・査定グッズ</span><a href="#perks">特典を見る</a></p>
      ${cta()}
      <p class="fvprice">費用：<b>加盟時の合計110万円（税込）</b>＝加盟金55万円・研修費22万円・開業サポート費23万円・保証金10万円。<b>月額55,000円（税別）</b>。車を買い取る資金として300万〜500万円が別に必要です。出品料・成約手数料は別途です。<a href="#price">費用の詳細を見る</a></p>
    </div>
    <figure class="hero-photo">
      <img src="/images/buymo/buy-card.webp" alt="住宅の前に停まるシルバーのミニバン（イメージ）" width="1448" height="998" fetchpriority="high" decoding="async">
      <ul class="tags" aria-label="特長"><li>${ic('store')}店舗なし</li><li>${ic('car')}在庫を持たない</li><li>${ic('mobile')}スマホで管理</li></ul>
      <figcaption class="credit">写真はイメージです</figcaption>
    </figure>
  </div>
</section>

<section class="sec alt" id="worries" data-pasona="problem" aria-labelledby="worries-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">こんなお悩みはありませんか？</span>
      <h2 id="worries-h"><span class="ib">はじめたい気持ちはある。</span><span class="ib">でも、分からないことが多い。</span></h2>
      <p>副業や新しいビジネスとして車買取に興味があっても、最初はこんな不安を抱える方が多いのではないでしょうか。</p>
    </div>
    <ul class="worries">${worries}</ul>
    <p class="bridge">${ic('down')}<span>そのお悩み、一人で抱えなくて大丈夫です。</span></p>
  </div>
</section>

<section class="sec" id="empathy" data-pasona="affinity" aria-labelledby="empathy-h">
  <div class="wrap">
    <div class="emp">
      <div class="sh">
        <span class="kicker">その不安は、当然です</span>
        <h2 id="empathy-h"><span class="ib">最初から、すべてを</span><span class="ib">一人で抱える必要はありません</span></h2>
        <p>車買取をはじめようとすると、集客・査定・資金・売り先のすべてを自分で用意しなければならないように見えます。未経験の方や、副業として考えている方が不安を感じるのは当然のことです。</p>
        <p>バイモFCは、その一つひとつを本部と分担する形にしています。加盟者は、お客さまへの対応に時間を使えます。</p>
      </div>
      <figure class="photo">
        <img src="/hero-seminar.jpg" alt="窓際の机でノートパソコンに向かって作業する人（イメージ）" width="1376" height="768" loading="lazy" decoding="async">
        <figcaption class="credit">写真はイメージです</figcaption>
      </figure>
    </div>
    <div class="alone">${alone}</div>
    <div class="foryou rv">
      <h3>${ic('users')}こんな方に向いています</h3>
      <ul>${li(FOR_YOU, 'check')}</ul>
    </div>
  </div>
</section>

<section class="sec alt" id="features" data-pasona="solution" aria-labelledby="features-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">バイモFCの特長</span>
      <h2 id="features-h"><span class="ib">未経験からでも進めやすい、</span><span class="ib">6つの特長</span></h2>
      <p>店舗や在庫を持たず、スマホと車で動ける形。査定から再販までの仕組みは本部が用意します。</p>
    </div>
    <div class="feats">${feats}</div>
  </div>
</section>

<section class="sec" id="anshin" data-pasona="solution" aria-labelledby="anshin-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">初めてでも安心の2本柱</span>
      <h2 id="anshin-h"><span class="ib">査定も契約も、</span><span class="ib">一人で抱えずに進められます</span></h2>
      <p>「査定価格の判断に自信がない」「契約の手続きが難しそう」。この2つの不安に、専用のシステムと本部のサポートで応えます。</p>
    </div>
    <div class="pillars">
      <article class="pillar sa rv" aria-labelledby="pl1-h">
        <div class="pl-h"><span class="pl-ic">${ic('search')}</span><div><span class="pl-no">安心 1｜査定</span><h3 id="pl1-h"><span class="ib">相場を検索し、</span><span class="ib">本部と一緒に値決め</span></h3></div></div>
        <p class="pl-lead">専用の査定システムで相場を検索して根拠を確かめ、金額は本部と一緒に決めます。初めての方でも、価格の判断を一人で抱えません。</p>
        <ol class="pl-flow" aria-label="査定の流れ">
          <li><span class="pn">1</span><div><strong>車両情報・写真を<span class="ib">専用システムに入力</span></strong><small>車種・年式・走行距離などの情報と、決まったカットの写真を入力します</small></div></li>
          <li><span class="pn">2</span><div><strong>相場を検索して、根拠を確認</strong><small>似た条件の車の相場を見て、金額の考え方を確かめます</small></div></li>
          <li class="key"><span class="pn">3</span><div><strong>本部と一緒に値決め</strong><small>本部が内容を確認し、加盟者と一緒に金額を決めます</small><em class="tag">一人で決めません</em></div></li>
          <li><span class="pn">4</span><div><strong>お客さまへ説明</strong><small>相場と、決めた金額の考え方をお客さまに説明します</small></div></li>
        </ol>
        <p class="pl-key">${ic('check')}<span>価格は、加盟者が一人で決めるのではなく、<span class="ib">本部と一緒に決めます。</span></span></p>
        <p class="pl-note">※相場は金額の考え方を確かめるための目安です。その金額での買取・売却や、価格・収益をお約束するものではありません。</p>
      </article>
      <article class="pillar ct rv" aria-labelledby="pl2-h">
        <div class="pl-h"><span class="pl-ic">${ic('file')}</span><div><span class="pl-no">安心 2｜契約</span><h3 id="pl2-h"><span class="ib">システムと電子契約で、</span><span class="ib">手続きを分かりやすく</span></h3></div></div>
        <p class="pl-lead">契約まわりはシステムで進めます。電子契約とAIの活用で入力や確認の手間を減らし、初めての方でも手続きを進めやすくしています。</p>
        <ol class="pl-flow" aria-label="契約の流れ">
          <li><span class="pn">1</span><div><strong>システム上で必要事項を<span class="ib">入力・確認</span></strong><small>お客さま・車両・金額などを、画面の項目に沿って入力し、確認します</small></div></li>
          <li><span class="pn">2</span><div><strong>電子契約で手続き</strong><small>紙の書類を一から用意するのではなく、電子契約で手続きを進めます</small></div></li>
          <li><span class="pn">3</span><div><strong><span class="ib">AIの活用で手間を減らし、</span><span class="ib">進み具合も分かる</span></strong><small>入力や確認の手間をAIの活用で減らします。手続きの進み具合は、システムで確認できます</small><span class="pl-st" aria-label="進み具合の表示の例"><span>表示の例：</span><i>下書き</i>${ic('arrow')}<i>署名待ち</i>${ic('arrow')}<i>締結済み</i></span></div></li>
        </ol>
        <p class="pl-key">${ic('check')}<span>AIは手間を減らすための補助です。<span class="ib">内容の最終確認は、</span><span class="ib">加盟者と本部が行います。</span></span></p>
        <p class="pl-note">※利用する電子契約サービスや手続きの詳細は、資料請求・相談の際にご案内します。画面の表示は開発中のもので、変更になる場合があります。</p>
      </article>
    </div>
  </div>
</section>

<section class="sec alt" id="functions" data-pasona="solution" aria-labelledby="functions-h">
  <div class="wrap">
    <div class="sh">
      <span class="kicker">5つの機能</span>
      <h2 id="functions-h"><span class="ib">査定から再販まで、</span><span class="ib">5つの機能でつなぐ</span></h2>
      <p>買い取るまで（査定・契約・入金）と、売り先へつなぐまで（在庫・再販／出口）を、仕組みとしてつないでいます。</p>
    </div>
    <figure class="ban">
      <img src="/lp/fc/five-functions.svg" alt="図：5つの機能。査定、契約、入金で買い取り、在庫、再販／出口で売り先へつなぐ。" width="960" height="380" loading="lazy" decoding="async">
    </figure>
    <div class="funcs">${funcs}</div>
    <div class="tools rv">
      <figure class="ban">
        <img src="/lp/fc/system-screens.svg" alt="画面イメージ：受付→査定→契約→管理。チャット査定・写真撮影フロー・AI電話受付・案件の管理を、パソコンとスマートフォンの画面で扱い、記録は一か所に残る。" width="960" height="520" loading="lazy" decoding="async">
        <figcaption>画面は開発中のイメージです。表示項目・名称は変更になる場合があります。</figcaption>
      </figure>
      <div>
        <h3>受付から管理まで、スマホで</h3>
        <p>お客さまからの受付、写真の確認、案件や契約の記録はスマホで扱えます。研修もスマホで受けられます。</p>
        <ul>${tools}</ul>
      </div>
    </div>
  </div>
</section>

<section class="sec dark" id="leads" data-pasona="solution" aria-labelledby="leads-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">集客の入口は2つ</span>
      <h2 id="leads-h"><span class="ib">2つの入口から、</span><span class="ib">査定・相談につなげる</span></h2>
      <p>お客さんをどう集めるかを、一から考える必要はありません。本部専用の査定案件と、外部の広告案件。2つの入口から、査定や相談の接点づくりを目指します。</p>
    </div>
    <figure class="ban">
      <img src="/lp/fc/leads-banner.svg" alt="図：入口1は本部専用の査定案件で、本部から加盟者へ。入口2は外部の広告案件で、広告を見た方からの問い合わせが加盟者への相談につながる。加盟者が査定・相談に対応する。" width="960" height="360" loading="lazy" decoding="async">
    </figure>
    <div class="lms">
      <article class="lm rv" aria-labelledby="lm1-h">
        <div class="lm-h"><span class="lm-ic">${ic('search')}</span><div><span class="lm-no">方法 1</span><h3 id="lm1-h">本部専用の査定案件から</h3></div></div>
        <p class="lm-lead">本部専用の査定案件を接点に、査定を希望する方とのつながりをつくり、加盟者の対応につなげる方法です。</p>
        <ol class="lm-flow" aria-label="方法1の流れ">
          <li><span class="k pt">接点</span><span><strong><span class="ib">査定を希望する方からの</span><span class="ib">申し込み</span></strong><small>本部専用の査定案件として、本部が受け付けます</small></span></li>
          <li><span class="k hq">本部</span><span><strong>受付・内容の確認とお渡し</strong><small>エリアや対応状況に応じて、加盟者へお渡しします</small></span></li>
          <li><span class="k fc">加盟者</span><span><strong><span class="ib">連絡・聞き取り・</span><span class="ib">写真の確認</span></strong><small>車種・年式・状態などを、決まった手順で確認します</small></span></li>
          <li><span class="k go">査定・相談</span><span><strong>査定とお客さまへの説明</strong><small>ご納得いただけた場合に、契約の手続きへ進みます</small></span></li>
        </ol>
        <div class="lm-chk"><b>${ic('help')}資料請求・相談で確認すること</b><ul><li>配分の条件</li><li>対象エリア</li><li>費用の扱い</li></ul></div>
      </article>
      <article class="lm ad rv" aria-labelledby="lm2-h">
        <div class="lm-h"><span class="lm-ic">${ic('megaphone')}</span><div><span class="lm-no">方法 2</span><h3 id="lm2-h">外部の広告案件から</h3></div></div>
        <p class="lm-lead">外部の広告案件を接点に、広告を見た方からの問い合わせ・査定のご希望を、加盟者への相談・査定につなげる方法です。</p>
        <ol class="lm-flow" aria-label="方法2の流れ">
          <li><span class="k pt">接点</span><span><strong><span class="ib">広告を見た方からの</span><span class="ib">問い合わせ・査定のご希望</span></strong><small>外部の広告案件をきっかけに寄せられます</small></span></li>
          <li><span class="k ex">相談へ</span><span><strong><span class="ib">問い合わせを、</span><span class="ib">加盟者への相談へ</span></strong><small>つなぎ方の詳細は、資料請求・相談で確認してください</small></span></li>
          <li><span class="k fc">加盟者</span><span><strong>相談への連絡・聞き取り</strong><small>相談のあった方に連絡し、車の情報を確認します</small></span></li>
          <li><span class="k go">査定・相談</span><span><strong>査定とお客さまへの説明</strong><small>ご納得いただけた場合に、契約の手続きへ進みます</small></span></li>
        </ol>
        <div class="lm-chk"><b>${ic('help')}資料請求・相談で確認すること</b><ul><li>外部の広告案件の内容</li><li>条件</li><li>対象エリア</li><li>費用の扱い</li></ul></div>
      </article>
    </div>
    <p class="note">※どちらの方法も、集客や案件の獲得、案件の件数・時期・収益をお約束するものではありません。配分の条件・対象エリア・費用の扱い、外部の広告案件の内容・条件は、このページでは定めていません。詳細は資料請求・相談で確認してください。</p>
  </div>
</section>

<section class="sec alt" id="work" data-pasona="solution" aria-labelledby="work-h">
  <div class="wrap">
    <div class="sh">
      <span class="kicker">仕事内容と流れ</span>
      <h2 id="work-h"><span class="ib">1台の買取は、</span><span class="ib">この7つの流れで進みます</span></h2>
      <p>加盟者が担うのは、お客さまとのやり取りと査定・契約です。資金と売り先は本部が支えます。</p>
    </div>
    <ol class="work">${work}</ol>
    <p class="work-legend"><span><i style="background:var(--blue3)"></i>加盟者が担う</span><span><i style="background:var(--yellow)"></i>本部が担う</span></p>
    <div class="duo">
      <figure>
        <img src="/images/buymo/sell-appraisal.webp" alt="車の横でお客さまにタブレットを見せながら説明するスタッフ（イメージ）" width="1448" height="1086" loading="lazy" decoding="async">
        <figcaption><b>査定・お客さまへの説明</b><span>写真はイメージです</span></figcaption>
      </figure>
      <figure>
        <img src="/images/buymo/quality-inspection.webp" alt="ボンネットを開けてエンジンルームを確認する整備士（イメージ）" width="1448" height="1086" loading="lazy" decoding="async">
        <figcaption><b>車両の状態の確認</b><span>写真はイメージです</span></figcaption>
      </figure>
    </div>
    <h3 class="sub-h">${ic('users')}本部と加盟者の分担</h3>
    <figure class="ban">
      <img src="/lp/fc/roles-banner.svg" alt="図：本部は仕組みを用意し、仕組み・教育・案件の配分を加盟者へ。加盟者はお客さま対応を担う。分担は契約で確認。" width="960" height="420" loading="lazy" decoding="async">
    </figure>
    <div class="split">${split}</div>
    <p class="note">※分担の詳細は契約内容によります。資料請求・ご相談の際にご案内します。</p>
  </div>
</section>

<section class="ctaband" aria-labelledby="cb1-h">
  <div class="wrap">
    <div><h2 id="cb1-h">仕組みの詳しい内容は、資料で確認できます</h2><p>査定の値決めや契約の進め方も、資料と個別相談で確認できます。資料請求・相談は、加盟の申し込みではありません。</p></div>
    ${cta(true)}
  </div>
</section>

<section class="sec" id="price" data-pasona="offer" aria-labelledby="price-h">
  <div class="wrap">
    <figure class="band">
      <img src="/lp/fc/price-band.svg" alt="費用の見方：金額・含まれるもの・別途費用" width="960" height="260" loading="lazy" decoding="async">
    </figure>
    <div class="sh">
      <span class="kicker">費用・加盟条件</span>
      <h2 id="price-h"><span class="ib">加盟にかかる費用と、</span><span class="ib">含まれるもの</span></h2>
      <p>費用は下の表のとおりです。表にない費用と、資料請求・相談で確認できることもあわせて示します。</p>
    </div>
    <div class="ptable" role="table" aria-label="費用">${priceRows}</div>
    <h3 class="sub-h" id="calc">${ic('car')}1台の計算例</h3>
    <p class="calc-f"><b>粗利</b>＝落札額 − 買取額 − 会場手数料・陸送費<br><b>手元に残る額</b>＝粗利 − 成約・出品手数料（税込）</p>
    <div class="calcs">${calc}</div>
    <p class="note">※しくみを説明するための例で、価格・収益をお約束するものではありません。実際の金額は車種・状態・相場などで変わり、赤字になることもあります。月額や税金などを引く前の金額です。</p>
    <div class="incl">
      <div class="ibox in rv"><h3><i style="background:var(--blue3)"></i>加盟後に利用できる仕組み・サポート</h3><ul>${li(INCLUDED, 'check')}</ul></div>
      <div class="ibox sep rv"><h3><i style="background:var(--yellow2)"></i>別途かかる費用</h3><ul>${li(SEPARATE, 'alert')}</ul></div>
      <div class="ibox cf rv"><h3><i style="background:var(--blue)"></i>資料請求・相談で確認できること</h3><ul>${li(CONFIRM, 'help')}</ul></div>
    </div>
    <ul class="pnotes">
      <li>月額の内訳として本ページに記載しているのは「システム料22,000円を含む」ことのみです。月額の詳細は資料請求・ご相談の際にご案内します。</li>
      <li>正式な条件は、契約書・資料の記載が優先します。</li>
    </ul>
  </div>
</section>

<section class="sec alt" id="perks" data-pasona="offer" aria-labelledby="perks-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">${ic('gift')}加盟プレゼント特典</span>
      <h2 id="perks-h"><span class="ib">開業時の準備がそろう、</span><span class="ib">5つの加盟プレゼント特典</span></h2>
      <p>加盟いただいた方へのプレゼントとして、開業時に必要になりやすいものを用意しています。</p>
    </div>
    <ul class="perks">${perkCards}</ul>
    <p class="note center">※特典の詳しい内容や条件は資料請求・相談で確認してください。画像はイメージです。</p>
  </div>
</section>

<section class="ctaband" aria-labelledby="cb2-h">
  <div class="wrap">
    <div><h2 id="cb2-h">費用と条件を、資料でゆっくり確かめる</h2><p>加盟プレゼント特典の詳しい内容や、集客の2つの入口の条件、副業として始める場合の進め方もご相談いただけます。</p></div>
    ${cta(true)}
  </div>
</section>

<section class="sec alt" id="before" data-pasona="narrowing" aria-labelledby="before-h">
  <div class="wrap">
    <div class="sh">
      <span class="kicker">はじめる前に</span>
      <h2 id="before-h"><span class="ib">加盟の前に、</span><span class="ib">確認していただきたいこと</span></h2>
      <p>どなたでもすぐに始められる、という制度ではありません。始めてから困らないよう、先に確認していただきたいことをまとめました。</p>
    </div>
    <ul class="before">${before}</ul>
    <div class="notfit">
      <figure class="photo">
        <img src="/images/kaitori/blog/takaku-uru-consult.webp" alt="スマートフォンの画面を一緒に見ながら話す3人（イメージ）" width="1264" height="848" loading="lazy" decoding="async">
        <figcaption class="credit">写真はイメージです</figcaption>
      </figure>
      <div class="nbox rv">
        <h3>${ic('close')}次のような方には、おすすめしていません</h3>
        <ul>${li(FIT_NO, 'minus')}</ul>
        <p>迷っている点があれば、資料請求・相談の際にそのままお聞きください。</p>
      </div>
    </div>
  </div>
</section>

<section class="sec" id="steps" data-pasona="action" aria-labelledby="steps-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">開業までのステップ</span>
      <h2 id="steps-h"><span class="ib">資料請求から開始まで、</span><span class="ib">5つのステップ</span></h2>
      <p>まずは資料請求・相談から。審査と契約内容の確認を経て、準備を整えてから始めます。</p>
    </div>
    <figure class="ban">
      <img src="/lp/fc/steps-banner.svg" alt="図：開業までの5ステップ。1 相談、2 審査、3 契約、4 準備、5 開始。" width="960" height="320" loading="lazy" decoding="async">
    </figure>
    <ol class="steps">${steps}</ol>
  </div>
</section>

<section class="sec alt" id="faq" data-pasona="action" aria-labelledby="faq-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">よくある質問</span>
      <h2 id="faq-h">よくある質問</h2>
    </div>
    <div class="faq">${faq}</div>
  </div>
</section>

<section class="ctaban" data-pasona="action" aria-labelledby="ctaban-h">
  <img class="bg" src="/images/buymo/hero-premium.webp" alt="夕暮れの店舗の前に停まる大型SUV（イメージ）" width="1672" height="941" loading="lazy" decoding="async">
  <div class="wrap">
    <div class="in">
      <span class="k">資料請求・個別相談</span>
      <h2 id="ctaban-h"><span class="ib">新しい挑戦の前に、</span><span class="ib">まずは資料で確かめる</span></h2>
      <p>仕組み・集客の入口・費用・始め方を、資料と個別相談でご確認いただけます。資料請求・相談は、加盟の申し込みではありません。</p>
      ${cta(true)}
    </div>
  </div>
  <span class="credit">写真はイメージです</span>
</section>

<section class="sec dark" id="apply" data-pasona="action" aria-labelledby="apply-h">
  <div class="wrap ctabox">
    <div>
      <div class="sh">
        <span class="kicker">資料請求・個別相談</span>
        <h2 id="apply-h"><span class="ib">まずは、資料請求・</span><span class="ib">相談から</span></h2>
        <p>資料請求・相談は、加盟の申し込みではありません。お申し込みのあとは、次の順番で進みます。</p>
      </div>
      <ol class="flow">${flow}</ol>
    </div>

    <form class="form" id="leadForm" action="/lp/fc/apply" method="post" accept-charset="UTF-8" aria-describedby="formNote">
      <div class="formnote" id="formNote">${ic('shield')}<div>お申し込みは、加盟の申し込みではありません。担当よりご連絡し、資料のお送りや個別相談の日程をご案内します。</div></div>
      <div class="done" id="formDone" hidden tabindex="-1">
        <div class="big">${ic('check')}</div>
        <h3>お申し込みを受け付けました</h3>
        <p>ご入力のメールアドレスに、受付のお知らせをお送りしました。担当より通常1〜3営業日でご連絡します。</p>
      </div>
      <div id="formBody">
      <fieldset style="border:0;margin:0;padding:0">
        <legend class="sr">お申し込みの種類</legend>
        <div class="seg">
          <label><input type="radio" name="kind" value="doc" checked><span>${ic('file')}資料請求</span></label>
          <label><input type="radio" name="kind" value="consult"><span>${ic('users')}個別相談</span></label>
        </div>
      </fieldset>
      <div class="fg two">
        <div class="fld"><label for="f-name">お名前<span class="rq">必須</span></label><input id="f-name" name="name" type="text" placeholder="例）山田 太郎" autocomplete="name" required maxlength="100"></div>
        <div class="fld"><label for="f-company">会社名・屋号（任意）</label><input id="f-company" name="company" type="text" placeholder="例）〇〇商店" autocomplete="organization" maxlength="100"></div>
        <div class="fld"><label for="f-tel">電話番号<span class="rq">必須</span></label><input id="f-tel" name="phone" type="tel" inputmode="tel" placeholder="例）090-0000-0000" autocomplete="tel" required maxlength="30"></div>
        <div class="fld"><label for="f-mail">メールアドレス<span class="rq">必須</span></label><input id="f-mail" name="email" type="email" inputmode="email" placeholder="例）name@example.com" autocomplete="email" required maxlength="200"></div>
        <div class="fld"><label for="f-area">開業希望エリア</label><input id="f-area" name="area" type="text" placeholder="例）福島県いわき市" autocomplete="address-level2" maxlength="100"></div>
        <div class="fld"><label for="f-type">現在のご状況</label>
          <select id="f-type" name="situation"><option value="">選択してください</option><option>会社員などで、副業として検討している</option><option>新しいビジネスとして検討している</option><option>自営業・個人事業主</option><option>自動車関連の仕事をしている</option><option>その他</option></select>
        </div>
      </div>
      <div class="fg" style="margin-top:14px">
        <div class="fld"><label for="f-msg">確認したいこと</label><textarea id="f-msg" name="message" placeholder="例）副業として始める場合の進め方、集客の2つの入口の条件など" maxlength="2000"></textarea></div>
      </div>
      <div class="hp" aria-hidden="true"><label for="f-website">ウェブサイト（入力しないでください）</label><input id="f-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
      <label class="consent"><input type="checkbox" name="privacy_consent" value="1" required><span><a href="/privacy" target="_blank" rel="noopener">プライバシーポリシー</a>に同意のうえ、送信します。</span></label>
      <p class="form-msg" id="formMsg" role="alert" hidden></p>
      <button type="submit" class="btn btn-y btn-lg submit" id="leadSubmit">${ic('arrow')}<span id="submitLabel">資料を請求する</span></button>
      <p class="tiny">ご入力いただいた情報は、お申し込みへのご連絡と資料のご案内のために使います。</p>
      </div>
    </form>
  </div>
</section>
</main>

<footer class="ft-site">
  <div class="wrap">
    <a class="brand" href="#top"><img src="/brand/buymo-logo-white.png" alt="BUYMO" width="51" height="26"><span class="fc">FC</span></a>
    <p>バイモFC 車買取フランチャイズ加盟店募集</p>
    <p>運営：合同会社アイズ／〒979-0204 福島県いわき市四倉町細谷字大町1番</p>
    <nav class="ft-links" aria-label="運営情報">
      <a href="/company">会社概要</a>
      <a href="/tokushoho">特定商取引法に基づく表記</a>
      <a href="/privacy">プライバシーポリシー</a>
      <a href="/">BUYMO トップ</a>
    </nav>
    <p class="copy">© 合同会社アイズ</p>
  </div>
</footer>

<div class="sticky" id="sticky" aria-label="お申し込み">
  <a class="btn btn-y" href="#apply" data-kind="doc">${ic('file')}資料請求</a>
  <a class="btn btn-b" href="#apply" data-kind="consult">${ic('users')}個別相談</a>
</div>

<script>${script}</script>
</body>
</html>`;
