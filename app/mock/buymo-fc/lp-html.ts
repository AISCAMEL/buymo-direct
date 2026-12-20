// バイモFC（車買取FC加盟店募集）単体LP — 確認用モックのHTML。
// route.ts から単体のHTMLとして返す（サイト共通のレイアウトは通さない）。
//
// 読み手：理系出身・技術系の起業家／起業検討者。
// 構成（ページ上には構成名を出さない）：
//   課題の構造（どこで止まるか・症状→原因→必要なもの）
//   → セルフチェック（作ることに集中して売る仕組みが後回しになる状況への共感）
//   → 仕組み（入力→処理→出力、本部と加盟者の分担）
//   → 費用と含まれるもの（料金表・別途費用・資料で確認する項目）
//   → 向き／不向きと判断材料（確認すべき質問・検討ステップ）
//   → 資料請求・相談（次に何が起きるか）
// 注意：
// - 他サービスの説明、根拠のない数字や断定表現は入れない（禁止語は tests/mock-buymo-fc.test.ts で確認）。
// - 料金は確定条件のみ（加盟金・保証金・月額）。出品料・成約手数料は金額を書かない。月額の内訳はシステム料のみ。
// - フォームは送信しない（action なし・ボタンは type="button"・送信時はモックである旨を表示）。
// - セルフチェックは画面上で数えるだけ（送信・保存しない）。
// - 画像は自社ロゴ（/brand）以外使わず、図はCSS／インラインSVGで描く。

const ICONS: Record<string, string> = {
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  learn: '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
  board: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98"/>',
  star: '<path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8M16 17H8M10 9H8"/>',
  bubble: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/>',
  up: '<path d="m23 6-9.5 9.5-5-5L1 18"/><path d="M17 6h6v6"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/>',
  calc: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M8 10h.01M16 10h.01M12 10h.01M8 14h.01M16 14h.01M12 14h.01"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  minus: '<path d="M5 12h14"/>',
  megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  car: '<path d="M3 16v-3l2-5a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 8l2 5v3a1 1 0 0 1-1 1h-1M5 17H4a1 1 0 0 1-1-1M9 17h6M3 13h18"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
};

function ic(name: string, cls = 'ic'): string {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ''}</svg>`;
}

// 車の側面シルエット（撮影ガイド用の枠線）
const CAR_SIDE =
  '<svg class="car-guide" viewBox="0 0 240 110" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M14 78c0-10 4-16 14-18l30-6 26-22c6-5 13-7 21-7h46c9 0 17 4 23 10l20 20 24 4c10 2 16 8 16 17v6c0 4-3 6-6 6h-16"/><path d="M14 78v6c0 3 2 4 5 4h21"/><path d="M78 88h88"/><circle cx="58" cy="88" r="16"/><circle cx="186" cy="88" r="16"/><path d="M92 54l20-22h36l22 22z"/><path d="M130 32v22"/></svg>';

// ── 課題：事業の工程分解 ─────────────────────────────────────────
const STAGES = [
  { n: '工程A', t: '作る', b: '技術・商品・サービスの品質をつくる', tag: '力を入れやすい工程' },
  { n: '工程B', t: '見つけてもらう', b: '問い合わせが継続的に入る入口をつくる', tag: '設計が後回しになりやすい' },
  { n: '工程C', t: '選んでもらう', b: '受付→査定→契約までの手順を定義する', tag: '設計が後回しになりやすい' },
  { n: '工程D', t: '続ける', b: '記録・会計・教育で、運営を回し続ける', tag: '設計が後回しになりやすい' },
];

// ── 課題：症状→構造的な原因→必要なもの ──────────────────────────
const CAUSES = [
  { s: '問い合わせの量が読めない', c: '入口が人脈・紹介・店頭など、個人に依存している', n: '継続的に問い合わせが入る入口' },
  { s: '問い合わせが契約までつながらない', c: '受付から査定・契約までの手順が定義されておらず、毎回その場で対応している', n: '手順が定義された受付・査定の流れ' },
  { s: '電話や連絡を取りこぼす', c: '受付が「誰かが手を空けていること」に依存している', n: '対応できないときにも受け付ける仕組み' },
  { s: '今どの案件がどこまで進んだか分からない', c: '案件・契約・口コミ・会計の情報が、紙や別々のツールに分散している', n: '工程ごとの記録を一か所で見られる管理' },
  { s: '人に任せられない・品質がそろわない', c: '手順が文書や教材になっておらず、本人の頭の中にしかない', n: '手順を学び直せる教育の仕組み' },
];

// ── セルフチェック ─────────────────────────────────────────────
const CHECKS = [
  '技術や商品の説明はできるが、「問い合わせがどこから来るか」は説明できない',
  '「まず作ってから、売り方はあとで考える」で進めてきた',
  '問い合わせから契約までの手順が、文書になっていない',
  '作業中に電話に出られず、折り返しが漏れたことがある',
  '顧客情報・契約・会計の記録が、紙や別々のツールに分かれている',
  '自分以外の人に業務を任せるための手順書や教材がない',
  '集客の施策を、効果を確かめないまま続けている',
  'お客さまの声（口コミ）を集める仕組みがない',
];

// ── 仕組み：構成要素（入力→処理→出力） ─────────────────────────
const MODULES = [
  { icon: 'chat', t: 'チャット査定', i: 'お客さまからの査定の相談（車の情報・写真）', p: '車種・年式・走行距離・状態などを順番に聞き取る', o: '査定に必要な情報がそろった案件' },
  { icon: 'camera', t: '写真撮影フロー', i: '査定対象の車', p: '1画面1カットのガイドで、決まった9カットを順番に撮影', o: '撮り方がそろった写真一式' },
  { icon: 'phone', t: 'AI電話受付', i: 'スタッフが対応できないときの着信', p: '用件・お車の情報・連絡先を聞き取り、要点をまとめる', o: '加盟店への通知と受付記録' },
  { icon: 'bubble', t: '加盟専用LINE教育', i: '研修動画・確認テスト・本部からのお知らせ', p: 'スマホで学び、確認テストで理解度を確かめる', o: '同じ手順で対応できるスタッフ' },
  { icon: 'board', t: '案件・契約・口コミ・会計管理', i: '各工程で発生する記録', p: '案件の段階・契約・口コミ・入出金を一か所で管理', o: '状況を一目で確認できる状態' },
];

// ── 本部／加盟者の分担 ─────────────────────────────────────────
const SPLIT = [
  { a: '集客', hq: '集客導線の運営、エリアの加盟店としての優先表示、本部に寄せられた買取のご相談の配分', fc: '受けた問い合わせ・配分された案件への対応' },
  { a: '受付', hq: 'チャット査定・AI電話受付の仕組みの提供', fc: '受付内容の確認、お客さまへの折り返し' },
  { a: '査定', hq: '写真撮影フロー・査定の手順の提供', fc: '査定の実施、お客さまへの説明' },
  { a: '契約', hq: '契約までの流れと、管理する仕組みの提供', fc: 'お客さまとの契約手続き' },
  { a: '管理', hq: '案件・契約・口コミ・会計の管理システムの提供', fc: '日々の記録と確認' },
  { a: '教育', hq: '加盟専用LINEの教育コンテンツと研修の提供', fc: '受講と、スタッフへの展開' },
];

// ── 料金 ─────────────────────────────────────────────────────
const PRICE_ROWS = [
  { item: '加盟金', amount: '550,000円', tax: '税別', note: 'お支払い方法などの詳細は、資料請求・相談時にご案内します。' },
  { item: '保証金', amount: '100,000円', tax: '税込', note: '取り扱いの詳細は、資料・契約内容でご確認いただけます。' },
  { item: '月額', amount: '55,000円', tax: '税別', note: 'システム料22,000円を含む' },
  { item: '出品料・成約手数料', amount: '別途', tax: '—', note: '詳細は資料請求・相談時にご案内' },
];

const INCLUDED = ['チャット査定', '写真撮影フロー', 'AI電話受付', '加盟専用LINE教育', '案件・契約・口コミ・会計管理', '本部サポート（買取案件の配分・研修・優先表示）'];
const SEPARATE = ['出品料・成約手数料（金額は資料請求・相談時にご案内）'];
const CONFIRM = ['出品料・成約手数料の金額と発生条件', '保証金の取り扱い', '買取案件の配分・優先表示の条件', '開業までに必要な準備・体制', 'お支払い方法'];

// ── 向き／不向き ──────────────────────────────────────────────
const FIT_YES = [
  '決まった手順に沿って動き、記録を見ながら改善していくのが苦にならない',
  '集客・受付・管理は仕組みを使い、自分は対応の質に時間を使いたい',
  '車に関心があり、お客さまと直接やり取りする仕事をしたい',
  '費用と条件を資料で確かめたうえで、自分で判断したい',
];
const FIT_NO = [
  '加盟すれば案件や収益が約束される、と考えている（配分の件数・時期・収益をお約束するものではありません）',
  '手順や記録の仕組みを使わず、すべて自己流で進めたい',
  'お客さまへの折り返し・査定の説明・契約手続きを、自分の側では担いたくない',
  '費用や条件を確かめずに、すぐに始めたい',
];

// ── 判断材料：確認すべき質問・検討の進め方 ─────────────────────────────
const QUESTIONS = [
  '出品料・成約手数料はいくらで、どんなときに発生するか',
  '保証金はどのように取り扱われるか',
  '買取案件の配分と優先表示は、どんな条件で行われるか',
  '本部と加盟者の分担のうち、自分の体制で担える範囲はどこまでか',
  '開業までに、どんな準備と体制が必要か',
  '契約の期間や、解約の条件はどうなっているか',
];

const DECIDE = [
  { t: '条件を資料で確認', b: 'このページの料金表と、資料に書かれた条件を照らし合わせます。' },
  { t: '質問を個別相談で解消', b: '上の「確認すべき質問」を持ち込み、不明点を残さないようにします。' },
  { t: '自分の体制と照合', b: '分担表の「加盟者が担うこと」を、自分の時間・人員で担えるか確かめます。' },
  { t: '審査・契約内容を確認して判断', b: '審査を経て、契約内容を確認したうえで加盟するかを決めます。' },
];

// ── 次に何が起きるか（開業までの流れ） ──────────────────────────────
const FLOW = [
  { t: '資料請求・個別相談のお申し込み', b: 'このページのフォームからお申し込みください。資料請求・相談は、加盟の申し込みではありません。' },
  { t: '担当者からのご連絡・資料のご案内', b: '仕組み・料金・開業までの流れをまとめた資料をご案内します。' },
  { t: '個別説明', b: '事業内容・ご希望のエリア・体制をうかがい、ご質問にお答えします。' },
  { t: '加盟審査', b: '事業者情報や必要書類を確認します。' },
  { t: 'ご契約', b: '契約内容・料金・保証金の取り扱いをご確認のうえ、加盟契約を締結します。' },
  { t: '研修・開業準備', b: '加盟専用LINEの教育コンテンツと本部研修で手順を学び、管理システムのアカウント発行や受付の設定を行います。' },
  { t: '開業', b: '買取のご相談の受付を開始します。開業後も本部がサポートします。' },
];

const FAQ = [
  { q: '車買取の経験がなくても加盟できますか？', a: '加盟専用LINEでの教育と本部研修で、査定・受付・契約・管理の手順を学べる体制を用意しています。加盟の可否は審査のうえでご案内します。' },
  { q: '技術職・研究職などの経験は、どう関係しますか？', a: '経験そのものを加盟の条件にはしていません。手順に沿って動き、記録を見ながら改善する進め方は、この仕組みと相性のよい進め方です。ご自身の経験の活かし方は、個別相談でお話しください。' },
  { q: '料金表以外にかかる費用はありますか？', a: '出品料・成約手数料が別途かかります。金額は資料請求・ご相談の際にご案内します。開業に必要な準備・体制についても、資料と個別説明でご案内します。' },
  { q: '月額55,000円（税別）には何が含まれますか？', a: '月額にはシステム料22,000円が含まれます。月額の詳細は資料請求・ご相談の際にご案内します。' },
  { q: '保証金はどのような扱いになりますか？', a: '保証金は100,000円（税込）です。取り扱いの詳細は、資料と契約内容でご確認いただけます。' },
  { q: '買取案件の配分は約束されますか？', a: '本部に寄せられた買取のご相談を、エリアや対応状況に応じて加盟店へお渡しします。配分の件数や時期、収益をお約束するものではありません。' },
  { q: '優先表示とは何ですか？', a: '本部の集客導線で、エリアの加盟店として優先的にご案内する仕組みです。表示の条件は資料でご案内します。' },
  { q: '本業や現在の仕事と並行できますか？', a: '必要な体制は、担う業務の範囲によって変わります。分担表の「加盟者が担うこと」をもとに、個別相談で確認してください。' },
  { q: '開業までどれくらいかかりますか？', a: '審査・契約・研修・準備の進み具合によって異なります。目安は個別相談でご案内します。' },
];

const PHOTO_STEPS = ['フロント', 'リア', '左側面', '右側面', '室内（前席）', '室内（後席）', 'メーター', 'エンジンルーム', 'キズ・へこみ'];

const css = `
:root{
  --ink:#0f1f24;--muted:#4b5f66;--line:#dbe5e3;--bg:#f6faf9;
  --navy:#071e24;--navy2:#0a2c34;--navy3:#0c3a44;--teal:#0f766e;--teal2:#0b5a54;
  --mint:#2de1bc;--mintbg:#e6faf6;--gold:#d4a017;--goldbg:#fbf3dc;--goldink:#2e2408;
  --red:#b42318;
  --r:18px;--shadow:0 10px 30px rgba(7,30,36,.10);
  --mono:ui-monospace,"SFMono-Regular",Menlo,Consolas,monospace;
}
*{box-sizing:border-box}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;font-family:"Noto Sans JP",system-ui,-apple-system,"Hiragino Sans","Yu Gothic",sans-serif;color:var(--ink);background:#fff;font-size:16px;line-height:1.85;letter-spacing:.02em;padding-bottom:84px}
@media(min-width:900px){body{padding-bottom:0}}
img{max-width:100%;display:block}
a{color:inherit}
.ic{width:22px;height:22px;flex:none}
.wrap{max-width:1120px;margin:0 auto;padding:0 20px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}

/* モック表示バー */
.mockbar{background:#fff4d6;color:#5b4300;font-size:12.5px;line-height:1.6;text-align:center;padding:7px 12px;border-bottom:1px solid #f0dca0}
.mockbar b{font-weight:900}

/* ヘッダー */
.hd{position:sticky;top:0;z-index:40;background:rgba(7,30,36,.94);backdrop-filter:saturate(1.2) blur(8px);-webkit-backdrop-filter:blur(8px);border-bottom:1px solid rgba(255,255,255,.08)}
.hd .wrap{display:flex;align-items:center;gap:16px;height:62px}
.brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:#fff}
.brand img{height:26px;width:auto}
.brand .fc{font-weight:900;font-size:13px;letter-spacing:.12em;color:var(--navy);background:var(--mint);border-radius:6px;padding:2px 8px;line-height:1.5}
.nav{display:none;margin-left:auto;gap:20px}
.nav a{color:rgba(255,255,255,.82);text-decoration:none;font-size:14px;font-weight:700}
.nav a:hover{color:#fff}
.hd-cta{margin-left:auto;display:flex;gap:8px}
@media(min-width:1000px){.nav{display:flex}.hd-cta{margin-left:8px}}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border-radius:14px;font-weight:900;text-decoration:none;border:0;cursor:pointer;font-family:inherit;line-height:1.3;transition:transform .15s,opacity .15s,background .15s}
.btn:hover{transform:translateY(-1px)}
.btn-gold{background:var(--gold);color:var(--goldink)}
.btn-gold:hover{background:#e0ad22}
.btn-line{background:transparent;color:#fff;border:1.5px solid rgba(255,255,255,.45)}
.btn-line:hover{background:rgba(255,255,255,.08)}
.btn-teal{background:var(--teal);color:#fff}
.btn-teal:hover{background:var(--teal2)}
.btn-sm{font-size:13px;padding:9px 14px;border-radius:10px}
.btn-lg{font-size:17px;padding:17px 26px}
.hd .btn-line.btn-sm{display:none}
@media(min-width:560px){.hd .btn-line.btn-sm{display:inline-flex}}

/* ヒーロー */
.hero{position:relative;overflow:hidden;background:radial-gradient(1100px 520px at 85% -10%,rgba(45,225,188,.18),transparent 60%),linear-gradient(160deg,var(--navy) 0%,var(--navy2) 55%,var(--navy3) 100%);color:#fff}
.hero:before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.045) 1px,transparent 1px);background-size:32px 32px;mask-image:linear-gradient(to bottom,#000 35%,transparent)}
.hero .wrap{position:relative;display:grid;gap:28px;padding-top:0;padding-bottom:56px;grid-template-areas:"photo" "txt" "sys"}
.hero .wrap > *{min-width:0}
.hero-txt{grid-area:txt}
.hero-photo{grid-area:photo;position:relative;margin:0 -20px;overflow:hidden}
.hero-photo img{display:block;width:100%;height:auto;aspect-ratio:16/10;object-fit:cover;object-position:58% 62%}
.hero-photo:after{content:"";position:absolute;inset:0;background:linear-gradient(to bottom,rgba(7,30,36,0) 55%,rgba(7,30,36,.96) 100%);pointer-events:none}
.hero-photo .tag{position:absolute;left:20px;top:16px;z-index:1;display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:900;color:var(--navy);background:var(--mint);border-radius:999px;padding:5px 12px}
.hero-photo .tag .ic{width:16px;height:16px}
.hero-photo .credit{position:absolute;right:14px;bottom:10px;z-index:1;font-size:12px;color:rgba(255,255,255,.78)}
.hero .sys{grid-area:sys}
@media(min-width:960px){
  .hero .wrap{grid-template-columns:.92fr 1.08fr;grid-template-areas:"txt photo" "txt sys";column-gap:44px;row-gap:0;padding-top:72px;padding-bottom:88px}
  .hero-txt{align-self:center}
  .hero-photo{margin:0;border-radius:26px;box-shadow:0 24px 60px rgba(0,0,0,.35);outline:1px solid rgba(255,255,255,.14)}
  .hero-photo img{aspect-ratio:16/10}
  .hero-photo:after{background:linear-gradient(to bottom,rgba(7,30,36,0) 50%,rgba(7,30,36,.7) 100%)}
  .hero-photo .credit{top:20px;bottom:auto;right:18px;background:rgba(7,30,36,.55);border-radius:999px;padding:2px 10px}
  .hero .sys{align-self:start;margin:-64px 0 0;background:rgba(7,30,36,.92);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);box-shadow:0 18px 40px rgba(0,0,0,.35)}
}
.eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:900;letter-spacing:.14em;color:var(--mint)}
.eyebrow:before{content:"";width:22px;height:2px;background:var(--mint)}
.hero h1{font-size:clamp(29px,6.4vw,44px);line-height:1.34;margin:14px 0 18px;font-weight:900;letter-spacing:.01em}
@media(min-width:960px){.hero h1{font-size:clamp(32px,2.9vw,40px)}}
.nw{white-space:nowrap}
.hero h1 em{font-style:normal;color:var(--mint)}
.hero .lead{font-size:clamp(15.5px,2.2vw,17.5px);color:rgba(255,255,255,.86);margin:0 0 24px;max-width:36em}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 28px;padding:0;list-style:none}
.chips li{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:700;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:6px 12px}
.chips .ic{width:16px;height:16px;color:var(--mint)}
.cta-row{display:flex;flex-wrap:wrap;gap:12px}
.cta-row .btn{flex:1 1 220px}
@media(min-width:560px){.cta-row .btn{flex:0 0 auto}}
.hero .fine{font-size:12.5px;color:rgba(255,255,255,.62);margin-top:16px}

/* ヒーローの構成図 */
.sys{position:relative;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.14);border-radius:22px;padding:22px 16px 16px}
.sys .cap{position:absolute;top:-12px;left:16px;font-size:12px;font-weight:700;background:var(--mint);color:var(--navy);border-radius:999px;padding:2px 10px}
.sys-grid{display:grid;gap:8px}
@media(min-width:560px){.sys-grid{grid-template-columns:1fr auto 1fr auto 1fr;align-items:stretch}}
.sys-col{background:rgba(7,30,36,.55);border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:12px}
.sys-col h3{margin:0 0 8px;font-family:var(--mono);font-size:12px;letter-spacing:.12em;color:var(--mint);font-weight:700}
.sys-col ul{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.sys-col li{display:flex;align-items:center;gap:6px;white-space:nowrap;font-size:13px;font-weight:700;line-height:1.45;background:rgba(255,255,255,.06);border-radius:8px;padding:6px 8px}
.sys-col li .ic{width:15px;height:15px;color:var(--mint)}
.sys-arrow{display:grid;place-items:center;color:var(--mint)}
.sys-arrow .ic{width:20px;height:20px;transform:rotate(90deg)}
@media(min-width:560px){.sys-arrow .ic{transform:none}}
.sys-base{margin-top:10px;display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;border:1px dashed rgba(45,225,188,.5);border-radius:12px;padding:9px 12px;color:rgba(255,255,255,.9)}
.sys-base .ic{width:16px;height:16px;color:var(--mint)}
.sys-base b{font-family:var(--mono);font-size:12px;letter-spacing:.1em;color:var(--mint);margin-right:4px}

/* 画像・バナー */
figure{margin:0}
.ban{margin:0 0 36px}
.ban img{display:block;width:100%;height:auto;border-radius:22px;box-shadow:var(--shadow);background:#e9f1ef}
.ban figcaption,.photo figcaption{font-size:12.5px;color:var(--muted);margin-top:8px;text-align:right}
.dark .ban figcaption{color:rgba(255,255,255,.66)}
.dark .ban img{background:var(--navy2);box-shadow:0 0 0 1px rgba(255,255,255,.12)}
.photo{margin:20px 0}
.photo img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;border-radius:18px;background:#e9f1ef}
.duo-h{display:flex;align-items:center;gap:8px;font-size:18px;font-weight:900;margin:40px 0 14px}
.duo-h .ic{color:var(--teal)}
.duo{display:grid;gap:16px}
@media(min-width:760px){.duo{grid-template-columns:1fr 1fr;gap:20px}}
.duo figure{position:relative;border-radius:18px;overflow:hidden;background:#e9f1ef}
.duo img{display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:cover}
.duo figcaption{position:absolute;left:0;right:0;bottom:0;padding:40px 16px 14px;background:linear-gradient(to bottom,rgba(7,30,36,0),rgba(7,30,36,.88));color:#fff}
.duo figcaption b{display:block;font-size:15.5px;line-height:1.5}
.duo figcaption span{display:block;font-size:12px;color:rgba(255,255,255,.75)}
.wide{position:relative;border-radius:22px;overflow:hidden;margin:0 0 28px;background:#e9f1ef}
.wide img{display:block;width:100%;height:auto;aspect-ratio:16/10;object-fit:cover;object-position:50% 40%}
@media(min-width:760px){.wide img{aspect-ratio:21/8}}
.wide figcaption{position:absolute;inset:auto 0 0 0;padding:56px 20px 16px;background:linear-gradient(to bottom,rgba(7,30,36,0),rgba(7,30,36,.9));color:#fff}
@media(min-width:760px){.wide figcaption{inset:0 auto 0 0;width:62%;display:flex;flex-direction:column;justify-content:center;padding:28px 40px;background:linear-gradient(90deg,rgba(7,30,36,.92),rgba(7,30,36,.6) 70%,rgba(7,30,36,0))}}
.wide figcaption b{display:block;font-size:clamp(19px,3vw,28px);font-weight:900;line-height:1.45}
.wide figcaption span{display:block;font-size:12.5px;color:rgba(255,255,255,.75);margin-top:6px}
.band{margin:0 0 36px}
.band img{display:block;width:100%;height:auto;border-radius:22px;box-shadow:var(--shadow);background:var(--navy2)}

/* CTAバナー */
.ctaban{position:relative;overflow:hidden;background:var(--navy);color:#fff}
.ctaban .bg{display:block;width:100%;height:auto;aspect-ratio:16/10;object-fit:cover;object-position:55% 60%}
.ctaban .wrap{position:relative;z-index:1;padding-top:32px;padding-bottom:56px}
.ctaban .k{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:900;letter-spacing:.12em;color:var(--mint)}
.ctaban .k:before{content:"";width:22px;height:2px;background:var(--mint)}
.ctaban h2{font-size:clamp(24px,4.2vw,36px);line-height:1.45;font-weight:900;margin:10px 0 12px;text-wrap:balance}
.ctaban p{margin:0 0 24px;color:rgba(255,255,255,.85);font-size:clamp(15px,2vw,17px);max-width:34em}
.ctaban .credit{position:absolute;right:14px;top:10px;z-index:2;font-size:12px;color:#fff;background:rgba(7,30,36,.62);border-radius:999px;padding:2px 10px}
@media(min-width:900px){
  .ctaban .bg{position:absolute;inset:0;height:100%;aspect-ratio:auto;object-position:80% 60%}
  .ctaban:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(7,30,36,.96) 0%,rgba(7,30,36,.86) 42%,rgba(7,30,36,.25) 75%,rgba(7,30,36,.05))}
  .ctaban .wrap{padding-top:96px;padding-bottom:96px}
  .ctaban .in{max-width:540px}
  .ctaban .credit{top:auto;bottom:12px}
}

/* セクション共通 */
section{scroll-margin-top:72px}
.sec{padding:72px 0}
@media(min-width:900px){.sec{padding:100px 0}}
.sec.alt{background:var(--bg)}
.sec.dark{background:linear-gradient(160deg,var(--navy),var(--navy3));color:#fff}
.sh{max-width:780px;margin:0 0 36px}
.sh.center{margin-left:auto;margin-right:auto;text-align:center}
.kicker{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:900;letter-spacing:.1em;color:var(--teal);margin-bottom:10px}
.kicker .no{font-family:var(--mono);font-size:12px;background:var(--mintbg);border-radius:6px;padding:1px 7px;letter-spacing:.04em}
.dark .kicker{color:var(--mint)}
.dark .kicker .no{background:rgba(45,225,188,.14)}
.sh h2{font-size:clamp(24px,4.4vw,36px);line-height:1.45;margin:0 0 14px;font-weight:900;text-wrap:balance}
.ib{display:inline-block}
.sh p{margin:0;color:var(--muted);font-size:clamp(15px,2vw,17px)}
.dark .sh p{color:rgba(255,255,255,.78)}
h3,h4{text-wrap:balance}
.sub-h{font-size:clamp(19px,3vw,23px);line-height:1.5;margin:56px 0 8px;font-weight:900;display:flex;align-items:center;gap:10px}
.sub-h .ic{color:var(--teal)}
.sub-p{margin:0 0 20px;color:var(--muted);font-size:15px}
.note{font-size:12.5px;color:var(--muted);margin-top:14px;line-height:1.7}

/* 工程分解 */
.stages{display:grid;gap:10px}
@media(min-width:860px){.stages{grid-template-columns:repeat(4,1fr);gap:0}}
.stage{position:relative;background:#fff;border:1px solid var(--line);border-radius:16px;padding:16px 16px 14px}
@media(min-width:860px){
  .stage{border-radius:0;border-right:0;padding:18px 26px 16px 22px}
  .stage:first-child{border-radius:16px 0 0 16px}
  .stage:last-child{border-radius:0 16px 16px 0;border-right:1px solid var(--line)}
  .stage:not(:last-child):after{content:"";position:absolute;right:-11px;top:50%;width:20px;height:20px;background:inherit;border-top:1px solid var(--line);border-right:1px solid var(--line);transform:translateY(-50%) rotate(45deg);z-index:1}
  .stage.ok:not(:last-child):after{border-color:#a7e4db}
}
.stage .n{font-family:var(--mono);font-size:12px;color:var(--muted)}
.stage h3{margin:2px 0 4px;font-size:18px}
.stage p{margin:0 0 10px;font-size:14px;color:var(--muted);line-height:1.65}
.stage .tag{display:inline-block;font-size:12px;font-weight:700;border-radius:999px;padding:2px 10px}
.stage.ok{background:var(--mintbg);border-color:#a7e4db}
.stage.ok .tag{background:#fff;color:var(--teal2);border:1px solid #a7e4db}
.stage.ng .tag{background:var(--goldbg);color:#6b4f00;border:1px solid #efd99a}
.stage-legend{display:flex;flex-wrap:wrap;gap:8px 18px;margin-top:12px;font-size:13px;color:var(--muted)}
.stage-legend span{display:inline-flex;align-items:center;gap:6px}
.stage-legend i{width:12px;height:12px;border-radius:3px;display:inline-block}

/* 原因の構造（3列の表。スマホは縦積み） */
.ctable{border:1px solid var(--line);border-radius:16px;overflow:hidden;background:#fff}
.crow{display:grid;grid-template-columns:1fr;border-top:1px solid var(--line)}
.crow:first-child{border-top:0}
.crow > div{padding:12px 16px;font-size:15px;line-height:1.7}
.crow > div[data-h]:before{content:attr(data-h);display:block;font-size:12px;font-weight:900;color:var(--muted);margin-bottom:2px;letter-spacing:.04em}
.crow .s{font-weight:900;padding-top:16px}
.crow .c{background:#fbfcfc}
.crow .n{color:var(--teal2);font-weight:700;padding-bottom:16px}
.crow .n .ic{width:16px;height:16px;vertical-align:-3px;margin-right:4px}
.crow.head{display:none}
@media(min-width:860px){
  .crow{grid-template-columns:1fr 1.4fr 1fr}
  .crow > div{padding:16px 18px;border-left:1px solid var(--line)}
  .crow > div:first-child{border-left:0}
  .crow > div[data-h]:before{display:none}
  .crow.head{display:grid;background:var(--navy3)}
  .crow.head > div{font-size:13px;font-weight:900;padding:11px 18px;color:#fff;border-left-color:rgba(255,255,255,.15)}
}

/* セルフチェック */
.affin{display:grid;gap:24px}
.affin > *{min-width:0}
@media(min-width:960px){.affin{grid-template-columns:.85fr 1.15fr;gap:48px;align-items:start}}
.affin .story p{margin:0 0 14px;font-size:16px}
.affin .story p.muted{color:var(--muted);font-size:15px}
.loop{margin:18px 0 0;background:var(--bg);border:1px solid var(--line);border-radius:16px;padding:16px}
.loop h3{margin:0 0 10px;font-size:15px;display:flex;align-items:center;gap:8px}
.loop h3 .ic{width:18px;height:18px;color:#8a6500}
.loop ol{list-style:none;margin:0;padding:0;display:grid;gap:6px;counter-reset:lp}
.loop li{counter-increment:lp;display:flex;gap:10px;align-items:flex-start;font-size:14.5px;line-height:1.6}
.loop li:before{content:counter(lp);flex:none;width:22px;height:22px;border-radius:50%;background:#fff;border:1px solid var(--line);display:grid;place-items:center;font-size:12px;font-weight:900;font-family:var(--mono)}
.loop .back{margin:10px 0 0;font-size:13px;color:var(--muted);display:flex;gap:6px;align-items:center}
.loop .back .ic{width:16px;height:16px;transform:scaleX(-1)}
.chk{background:#fff;border:1px solid var(--line);border-radius:20px;box-shadow:var(--shadow);padding:18px 16px}
@media(min-width:600px){.chk{padding:24px}}
.chk h3{margin:0 0 4px;font-size:18px}
.chk .hint{margin:0 0 14px;font-size:13px;color:var(--muted)}
.chk ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.chk label{position:relative;display:flex;gap:12px;align-items:flex-start;border:1.5px solid var(--line);border-radius:12px;padding:12px 14px;cursor:pointer;font-size:15px;line-height:1.6;transition:background .15s,border-color .15s}
.chk label:hover{border-color:#a7e4db}
.chk input{position:absolute;opacity:0;width:1px;height:1px}
.chk .box{flex:none;width:22px;height:22px;border-radius:6px;border:2px solid #9db3af;display:grid;place-items:center;margin-top:2px;background:#fff}
.chk .box .ic{width:14px;height:14px;color:#fff;opacity:0;stroke-width:3}
.chk input:checked + .box{background:var(--teal);border-color:var(--teal)}
.chk input:checked + .box .ic{opacity:1}
.chk input:focus-visible + .box{outline:2px solid var(--teal);outline-offset:2px}
.chk label.on{background:var(--mintbg);border-color:#a7e4db}
.result{margin-top:14px;border-radius:14px;background:var(--navy3);color:#fff;padding:14px 16px;display:grid;gap:8px}
.result .meter{height:8px;border-radius:999px;background:rgba(255,255,255,.15);overflow:hidden}
.result .meter i{display:block;height:100%;width:0;background:var(--mint);transition:width .25s}
.result .cnt{font-weight:700;font-size:14px}
.result .cnt span{font-family:var(--mono)}
.result p{margin:0;font-size:14px;color:rgba(255,255,255,.86);line-height:1.7}

/* 仕組み：全体フロー */
.pipe{display:grid;gap:8px}
.pipe > *{min-width:0}
@media(min-width:960px){.pipe{grid-template-columns:1fr 40px 1.2fr 40px 1fr;align-items:stretch;gap:0}}
.pcol{background:#fff;border:1px solid var(--line);border-radius:18px;padding:16px;box-shadow:var(--shadow)}
.pcol .ph{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.pcol .ph b{font-size:13px;letter-spacing:.06em;color:#fff;background:var(--teal);border-radius:6px;padding:2px 10px}
.pcol .ph span{font-weight:900;font-size:15px}
.pcol ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.pcol li{display:flex;gap:10px;align-items:flex-start;line-height:1.55;border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--bg)}
.pcol li .ic{width:18px;height:18px;color:var(--teal);margin-top:2px}
.pcol li strong{display:block;font-size:14.5px}
.pcol li small{display:block;color:var(--muted);font-size:13px;font-weight:400}
.pcol.proc li{background:#fff}
.pcol.proc .seq{counter-reset:pq}
.pcol.proc .seq li{counter-increment:pq}
.pcol.proc .seq li:before{content:counter(pq);flex:none;width:22px;height:22px;border-radius:50%;background:var(--teal);color:#fff;display:grid;place-items:center;font-family:var(--mono);font-size:12px;font-weight:700;margin-top:1px}
.parrow{display:grid;place-items:center;color:var(--teal);padding:2px 0}
.parrow .ic{width:24px;height:24px;transform:rotate(90deg)}
@media(min-width:960px){.parrow .ic{transform:none}}
.pbase{margin-top:12px;display:grid;gap:10px;background:var(--navy3);color:#fff;border-radius:16px;padding:14px 16px}
@media(min-width:760px){.pbase{grid-template-columns:auto 1fr;align-items:center;gap:16px}}
.pbase b{font-size:13px;letter-spacing:.08em;color:var(--mint)}
.pbase ul{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.pbase li{display:inline-flex;align-items:center;gap:6px;font-size:13.5px;font-weight:700;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:4px 12px}
.pbase li .ic{width:15px;height:15px;color:var(--mint)}

/* 集客の方法（2つ） */
.leads .ban{margin-bottom:24px}
.lms{display:grid;gap:16px}
.lms > *{min-width:0}
@media(min-width:900px){.lms{grid-template-columns:1fr 1fr;gap:20px}}
.lm{background:#fff;color:var(--ink);border-radius:20px;padding:20px 18px;box-shadow:0 14px 34px rgba(0,0,0,.22);display:flex;flex-direction:column}
@media(min-width:600px){.lm{padding:24px}}
.lm-h{display:flex;gap:14px;align-items:flex-start;margin-bottom:14px}
.lm-ic{flex:none;width:48px;height:48px;border-radius:14px;display:grid;place-items:center;background:var(--mintbg);color:var(--teal)}
.lm-ic .ic{width:24px;height:24px}
.lm.ad .lm-ic{background:var(--goldbg);color:#8a6400}
.lm-no{display:inline-block;font-size:12px;font-weight:900;letter-spacing:.08em;color:var(--teal2);background:var(--mintbg);border-radius:6px;padding:1px 8px;margin-bottom:4px}
.lm.ad .lm-no{color:#6b4f00;background:var(--goldbg)}
.lm h3{margin:0;font-size:clamp(19px,2.4vw,22px);line-height:1.45;font-weight:900;text-wrap:balance}
.lm-lead{margin:0 0 16px;font-size:15px;color:var(--muted);line-height:1.75}
.lm-flow{list-style:none;margin:0;padding:0;display:grid;gap:0}
.lm-flow li{position:relative;display:grid;grid-template-columns:92px 1fr;gap:12px;align-items:start;padding:0 0 18px}
.lm-flow li:last-child{padding-bottom:0}
.lm-flow li:not(:last-child):after{content:"";position:absolute;left:45px;top:30px;bottom:4px;width:2px;background:repeating-linear-gradient(var(--line) 0 6px,transparent 6px 10px)}
.lm-flow .k{position:relative;z-index:1;display:block;text-align:center;font-size:12.5px;font-weight:900;letter-spacing:.04em;border-radius:999px;padding:4px 0;line-height:1.5}
.lm-flow .k.pt{background:var(--goldbg);color:#6b4f00;border:1px solid #efd99a}
.lm-flow .k.hq{background:var(--navy3);color:var(--mint)}
.lm-flow .k.fc{background:var(--teal);color:#fff}
.lm-flow .k.go{background:var(--mintbg);color:var(--teal2);border:1px solid #a7e4db}
.lm-flow strong{display:block;font-size:15px;line-height:1.55}
.lm-flow small{display:block;font-size:13.5px;color:var(--muted);line-height:1.65;margin-top:2px}
.lm-chk{margin-top:18px;border-top:1px dashed var(--line);padding-top:14px}
.lm-chk b{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--ink)}
.lm-chk b .ic{width:16px;height:16px;color:var(--teal)}
.lm-chk ul{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:6px}
.lm-chk li{font-size:13px;font-weight:700;background:var(--bg);border:1px solid var(--line);border-radius:999px;padding:2px 12px}
.leads .note{color:rgba(255,255,255,.72);font-size:13px}

/* 仕組み：構成要素の仕様 */
.mods{display:grid;gap:12px}
@media(min-width:760px){.mods{grid-template-columns:repeat(2,1fr)}}
@media(min-width:1080px){.mods{grid-template-columns:repeat(3,1fr)}}
.mod{background:#fff;border:1px solid var(--line);border-radius:16px;padding:16px}
.mod h4{margin:0 0 12px;font-size:16.5px;display:flex;align-items:center;gap:10px;line-height:1.45}
.mod h4 span{width:36px;height:36px;border-radius:10px;background:var(--mintbg);color:var(--teal);display:grid;place-items:center;flex:none}
.mod h4 .ic{width:19px;height:19px}
.mod dl{margin:0;display:grid;gap:8px}
.mod dl div{display:grid;grid-template-columns:46px 1fr;gap:10px;align-items:start;font-size:14px;line-height:1.6}
.mod dt{font-size:12px;font-weight:900;text-align:center;border-radius:6px;padding:1px 0;margin-top:1px}
.mod dt.i{background:#eef3f2;color:var(--muted)}
.mod dt.p{background:var(--mintbg);color:var(--teal2)}
.mod dt.o{background:var(--teal);color:#fff}
.mod dd{margin:0}

/* 画面イメージ */
.views{display:grid;gap:22px;margin-top:28px}
.views > *{min-width:0}
@media(min-width:900px){.views{grid-template-columns:1fr 1fr;gap:16px}}
.panel{background:#fff;border:1px solid var(--line);border-radius:20px;box-shadow:var(--shadow);padding:20px 18px 18px;position:relative}
.panel .cap{position:absolute;top:-12px;left:16px;font-size:12px;font-weight:700;background:var(--navy3);color:#fff;border-radius:999px;padding:2px 10px}
.panel h4{margin:2px 0 12px;font-size:15px}
.shoot{display:grid;gap:14px}
.shoot > *{min-width:0}
@media(min-width:520px){.shoot{grid-template-columns:150px 1fr;align-items:start}}
.cam{background:#0b1316;border-radius:22px;padding:9px;max-width:190px;margin:0 auto;width:100%}
.cam .vf{aspect-ratio:3/4;border-radius:15px;background:linear-gradient(180deg,#2a3c40,#1a2629);position:relative;display:grid;place-items:center;color:rgba(45,225,188,.95);overflow:hidden}
.cam .vf .car-guide{width:86%;filter:drop-shadow(0 0 6px rgba(45,225,188,.35))}
.cam .vf .tag{position:absolute;top:9px;left:9px;right:9px;display:flex;justify-content:space-between;font-size:12px;color:#fff;font-weight:700}
.cam .vf .tag b{background:rgba(45,225,188,.2);border:1px solid rgba(45,225,188,.6);border-radius:999px;padding:0 8px;font-family:var(--mono)}
.cam .ctl{display:flex;justify-content:center;padding:10px 0 3px}
.cam .shutter{width:40px;height:40px;border-radius:50%;background:#fff;box-shadow:0 0 0 4px rgba(255,255,255,.25)}
.steps9{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;counter-reset:s}
.steps9 li{counter-increment:s;font-size:12px;font-weight:700;line-height:1.35;border:1px solid var(--line);border-radius:10px;padding:7px 3px;text-align:center;background:#fff;min-height:54px;display:flex;flex-direction:column;justify-content:center;gap:2px;letter-spacing:0}
.steps9 li:before{content:counter(s);font-size:12px;color:var(--muted);font-weight:900;font-family:var(--mono)}
.steps9 li.done{background:var(--mintbg);border-color:#a7e4db;color:var(--teal2)}
.steps9 li.now{background:var(--teal);border-color:var(--teal);color:#fff}
.steps9 li.now:before{color:rgba(255,255,255,.85)}
.tabs{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;margin-bottom:12px;scrollbar-width:none}
.tabs::-webkit-scrollbar{display:none}
.tabs button{flex:none;font-family:inherit;font-size:13px;font-weight:900;border:1px solid var(--line);background:#fff;color:var(--muted);border-radius:999px;padding:7px 14px;cursor:pointer}
.tabs button[aria-selected="true"]{background:var(--teal);border-color:var(--teal);color:#fff}
.tabpanel{display:none}
.tabpanel.on{display:block}
.kanban{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
@media(min-width:520px){.kanban{grid-template-columns:repeat(4,1fr)}}
.col{background:var(--bg);border-radius:12px;padding:8px;min-width:0}
.col h5{margin:0 0 8px;font-size:12px;color:var(--muted)}
.tk{background:#fff;border:1px solid var(--line);border-radius:10px;padding:8px;margin-bottom:6px}
.tk i{display:block;height:7px;border-radius:4px;background:#d7e3e1;margin-bottom:5px}
.tk i:nth-child(2){width:70%}
.tk i:last-child{margin-bottom:0;width:45%;background:#a7e4db}
.list{display:grid;gap:8px}
.li{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:13.5px}
.li .ic{color:var(--teal);width:20px;height:20px}
.li .pill{margin-left:auto;font-size:12px;font-weight:700;border-radius:999px;padding:2px 10px;background:var(--mintbg);color:var(--teal2);white-space:nowrap}
.li .pill.w{background:var(--goldbg);color:#7a5a00}
.li .grow{flex:1;min-width:0}
.li .grow i{display:block;height:7px;border-radius:4px;background:#d7e3e1;width:80%}
.li .grow i + i{margin-top:5px;width:50%}

/* 分担表 */
.split{border:1px solid var(--line);border-radius:16px;overflow:hidden;background:#fff}
.srow{display:grid;grid-template-columns:1fr;border-top:1px solid var(--line)}
.srow:first-child{border-top:0}
.srow > div{padding:10px 16px;font-size:15px;line-height:1.7}
.srow .a{font-weight:900;background:var(--bg);font-size:16px}
.srow .hq[data-h]:before,.srow .fc[data-h]:before{content:attr(data-h);display:inline-block;font-size:12px;font-weight:900;border-radius:6px;padding:0 8px;margin-right:8px;line-height:1.7}
.srow .hq[data-h]:before{background:var(--navy3);color:#fff}
.srow .fc[data-h]:before{background:var(--goldbg);color:#6b4f00}
.srow .fc{padding-bottom:14px}
.srow.head{display:none}
.srow.head .ic{width:18px;height:18px}
@media(min-width:860px){
  .srow{grid-template-columns:110px 1fr 1fr}
  .srow > div{padding:14px 18px;border-left:1px solid var(--line)}
  .srow > div:first-child{border-left:0}
  .srow .hq[data-h]:before,.srow .fc[data-h]:before{display:none}
  .srow.head{display:grid}
  .srow.head > div{font-size:14px;font-weight:900;padding:12px 18px;display:flex;align-items:center;gap:8px}
  .srow.head .hq{background:var(--navy3);color:#fff}
  .srow.head .fc{background:var(--goldbg);color:#5b4300}
  .srow.head .a{background:#fff}
}

/* 料金表 */
.ptable{border:1px solid var(--line);border-radius:16px;overflow:hidden;background:#fff;box-shadow:var(--shadow)}
.prow{display:grid;grid-template-columns:1fr auto;gap:4px 12px;padding:16px;border-top:1px solid var(--line);align-items:baseline}
.prow:first-child{border-top:0}
.prow .it{font-weight:900;font-size:16px}
.prow .am{font-size:clamp(22px,6vw,28px);font-weight:900;text-align:right;font-feature-settings:"tnum";white-space:nowrap;line-height:1.3}
.prow .am small{font-size:13px;font-weight:900;color:var(--teal2);background:var(--mintbg);border-radius:6px;padding:1px 7px;margin-left:6px;vertical-align:4px}
.prow .tx{display:none}
.prow .nt{grid-column:1 / -1;font-size:14px;color:var(--muted);line-height:1.7}
.prow.sep{background:#fffdf6}
.prow.sep .am{color:#6b4f00;font-size:20px}
.prow.head{display:none}
@media(min-width:860px){
  .prow{grid-template-columns:200px 190px 90px 1fr;gap:16px;padding:16px 20px;align-items:center}
  .prow .am{text-align:left;font-size:26px}
  .prow .am small{display:none}
  .prow .tx{display:block;font-weight:900;color:var(--teal2)}
  .prow .nt{grid-column:auto;font-size:15px}
  .prow.head{display:grid;background:var(--navy3);padding:11px 20px}
  .prow.head > div{font-size:13px;font-weight:900;color:#fff}
}
.incl{display:grid;gap:12px;margin-top:16px}
@media(min-width:860px){.incl{grid-template-columns:1.3fr 1fr 1fr}}
.ibox{background:#fff;border:1px solid var(--line);border-radius:16px;padding:16px}
.ibox h4{margin:0 0 10px;font-size:15.5px;display:flex;align-items:center;gap:8px}
.ibox h4 i{width:10px;height:10px;border-radius:3px;display:inline-block;flex:none}
.ibox ul{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.ibox li{display:flex;gap:8px;align-items:flex-start;font-size:14.5px;line-height:1.6}
.ibox li .ic{width:17px;height:17px;margin-top:3px}
.ibox.in li .ic{color:var(--teal)}
.ibox.sep{border-style:dashed;border-color:#c9b46a}
.ibox.sep li .ic{color:#8a6500}
.ibox.cf li .ic{color:var(--muted)}
.pnotes{margin:16px 0 0;padding-left:1.2em;color:var(--muted);font-size:13px;line-height:1.8}

/* 向き／不向き */
.fitcmp{display:grid;gap:14px}
@media(min-width:860px){.fitcmp{grid-template-columns:1fr 1fr}}
.fbox{border-radius:18px;padding:20px 18px;border:1px solid var(--line);background:#fff}
.fbox h3{margin:0 0 12px;font-size:18px;display:flex;align-items:center;gap:10px}
.fbox h3 span{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;flex:none}
.fbox h3 span .ic{width:18px;height:18px}
.fbox ul{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.fbox li{display:flex;gap:10px;align-items:flex-start;font-size:15px;line-height:1.7}
.fbox li .ic{width:18px;height:18px;margin-top:4px}
.fbox.yes{border-color:#a7e4db;background:linear-gradient(180deg,var(--mintbg),#fff 60%)}
.fbox.yes h3 span{background:var(--teal);color:#fff}
.fbox.yes li .ic{color:var(--teal)}
.fbox.no{background:linear-gradient(180deg,#fbf5f4,#fff 60%);border-color:#eed3cf}
.fbox.no h3 span{background:var(--red);color:#fff}
.fbox.no li .ic{color:var(--red)}
.judge{display:grid;gap:14px;margin-top:14px}
@media(min-width:960px){.judge{grid-template-columns:1fr 1fr}}
.qbox{background:#fff;border:1px solid var(--line);border-radius:18px;padding:20px 18px}
.qbox h3{margin:0 0 4px;font-size:17px;display:flex;align-items:center;gap:8px}
.qbox h3 .ic{color:var(--teal)}
.qbox .hint{margin:0 0 12px;font-size:13.5px;color:var(--muted)}
.qlist{list-style:none;margin:0;padding:0;display:grid;gap:8px;counter-reset:q}
.qlist li{counter-increment:q;display:flex;gap:10px;align-items:flex-start;font-size:15px;line-height:1.65;border-bottom:1px dashed var(--line);padding-bottom:8px}
.qlist li:last-child{border-bottom:0;padding-bottom:0}
.qlist li:before{content:"Q" counter(q);flex:none;font-family:var(--mono);font-size:12px;font-weight:700;color:var(--teal2);background:var(--mintbg);border-radius:6px;padding:1px 6px;margin-top:3px}
.dsteps{list-style:none;margin:0;padding:0;display:grid;gap:12px;counter-reset:d}
.dsteps li{counter-increment:d;position:relative;padding-left:40px}
.dsteps li:before{content:counter(d);position:absolute;left:0;top:1px;width:28px;height:28px;border-radius:8px;background:var(--navy3);color:#fff;display:grid;place-items:center;font-family:var(--mono);font-weight:700;font-size:13px}
.dsteps b{display:block;font-size:15.5px;line-height:1.5}
.dsteps span{font-size:14px;color:var(--muted);line-height:1.65}

/* 開業までの流れ（CTA内） */
.flow{list-style:none;padding:0;display:grid;counter-reset:f;margin:0}
.flow li{counter-increment:f;position:relative;padding:0 0 18px 56px}
.flow li:last-child{padding-bottom:0}
.flow li:before{content:counter(f);position:absolute;left:0;top:0;width:40px;height:40px;border-radius:50%;background:rgba(45,225,188,.14);color:var(--mint);border:1.5px solid rgba(45,225,188,.6);font-weight:900;display:grid;place-items:center;font-size:15px;font-family:var(--mono)}
.flow li:after{content:"";position:absolute;left:19px;top:44px;bottom:2px;width:2px;background:rgba(45,225,188,.3)}
.flow li:last-child:after{display:none}
.flow li:first-child:before{background:var(--gold);color:var(--goldink);border-color:var(--gold)}
.flow h3{margin:6px 0 2px;font-size:16.5px;line-height:1.5}
.flow p{margin:0;color:rgba(255,255,255,.78);font-size:14.5px;line-height:1.7}

/* FAQ */
.faq{max-width:860px;margin:0 auto;display:grid;gap:10px}
.faq details{background:#fff;border:1px solid var(--line);border-radius:16px;overflow:hidden}
.faq summary{list-style:none;cursor:pointer;display:flex;gap:12px;align-items:flex-start;padding:18px 18px;font-weight:900;font-size:16px;line-height:1.6}
.faq summary::-webkit-details-marker{display:none}
.faq summary:before{content:"Q";flex:none;width:28px;height:28px;border-radius:8px;background:var(--teal);color:#fff;display:grid;place-items:center;font-size:14px}
.faq summary:after{content:"";flex:none;margin-left:auto;width:10px;height:10px;border-right:2.5px solid var(--muted);border-bottom:2.5px solid var(--muted);transform:rotate(45deg);margin-top:7px;transition:transform .2s}
.faq details[open] summary:after{transform:rotate(-135deg);margin-top:12px}
.faq .a{display:flex;gap:12px;padding:0 18px 18px;color:var(--muted);font-size:15px}
.faq .a:before{content:"A";flex:none;width:28px;height:28px;border-radius:8px;background:var(--goldbg);color:#7a5a00;display:grid;place-items:center;font-weight:900;font-size:14px}

/* CTA・フォーム */
.ctabox{display:grid;gap:32px}
.ctabox > *{min-width:0}
@media(min-width:960px){.ctabox{grid-template-columns:.95fr 1.05fr;gap:48px;align-items:start}}
.ctabox .sh{margin-bottom:24px}
.form{background:#fff;color:var(--ink);border-radius:22px;padding:22px 18px;box-shadow:0 30px 70px rgba(0,0,0,.3)}
@media(min-width:600px){.form{padding:30px 28px}}
.mocknote{display:flex;gap:10px;background:#fff4d6;border:1px solid #f0dca0;color:#5b4300;border-radius:12px;padding:10px 12px;font-size:13px;line-height:1.6;margin-bottom:18px}
.mocknote .ic{width:18px;height:18px;margin-top:2px}
.seg{display:grid;grid-template-columns:1fr 1fr;gap:6px;background:var(--bg);border-radius:14px;padding:5px;margin-bottom:18px}
.seg label{position:relative}
.seg input{position:absolute;opacity:0;inset:0}
.seg span{display:flex;align-items:center;justify-content:center;gap:6px;border-radius:10px;padding:11px 6px;font-weight:900;font-size:14.5px;color:var(--muted);cursor:pointer;text-align:center}
.seg span .ic{width:18px;height:18px}
.seg input:checked + span{background:#fff;color:var(--teal);box-shadow:0 2px 8px rgba(7,30,36,.10)}
.seg input:focus-visible + span{outline:2px solid var(--teal)}
.fg{display:grid;gap:14px}
@media(min-width:600px){.fg.two{grid-template-columns:1fr 1fr}}
.fld label{display:block;font-size:14px;font-weight:900;margin-bottom:6px}
.fld label .rq{font-size:12px;background:var(--red);color:#fff;border-radius:4px;padding:0 6px;margin-left:6px;vertical-align:1px}
.fld input,.fld select,.fld textarea{width:100%;font-family:inherit;font-size:16px;border:1.5px solid #c9d8d5;border-radius:12px;padding:12px 14px;background:#fff;color:var(--ink)}
.fld textarea{min-height:96px;resize:vertical}
.fld input:focus,.fld select:focus,.fld textarea:focus{outline:none;border-color:var(--teal);box-shadow:0 0 0 3px rgba(15,118,110,.15)}
.form .submit{width:100%;margin-top:18px}
.form .tiny{font-size:12px;color:var(--muted);margin:10px 0 0;text-align:center}

/* 追従CTA（スマホ） */
.sticky{position:fixed;left:0;right:0;bottom:0;z-index:50;background:rgba(255,255,255,.96);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border-top:1px solid var(--line);padding:10px 12px calc(10px + env(safe-area-inset-bottom));display:grid;grid-template-columns:1fr 1fr;gap:8px;transform:translateY(110%);transition:transform .25s}
.sticky.show{transform:none}
.sticky .btn{font-size:15px;padding:14px 8px;border-radius:12px}
.sticky .btn .ic{width:18px;height:18px}
@media(min-width:900px){.sticky{display:none}}

/* フッター */
.ft-site{background:var(--navy);color:rgba(255,255,255,.7);font-size:13px;padding:36px 0 40px}
.ft-site .wrap{display:grid;gap:14px}
.ft-site .brand img{height:22px}
.ft-site p{margin:0;line-height:1.8}

/* モーダル */
.modal{position:fixed;inset:0;z-index:80;display:none;align-items:center;justify-content:center;padding:20px;background:rgba(7,30,36,.6)}
.modal.open{display:flex}
.modal .box{background:#fff;border-radius:20px;max-width:440px;width:100%;padding:26px 22px 22px;text-align:center;position:relative;box-shadow:0 30px 80px rgba(0,0,0,.35)}
.modal .box .big{width:56px;height:56px;border-radius:50%;background:#fff4d6;color:#8a6500;display:grid;place-items:center;margin:0 auto 12px}
.modal .box .big .ic{width:28px;height:28px}
.modal h3{margin:0 0 8px;font-size:19px}
.modal p{margin:0 0 18px;color:var(--muted);font-size:14.5px}
.modal .x{position:absolute;right:10px;top:10px;background:none;border:0;padding:8px;cursor:pointer;color:var(--muted)}

/* 表示アニメ */
.rv{opacity:0;transform:translateY(14px);transition:opacity .6s ease,transform .6s ease}
.rv.in{opacity:1;transform:none}
@media(prefers-reduced-motion:reduce){.rv{opacity:1;transform:none;transition:none}html{scroll-behavior:auto}}
`;

// ── 部品の組み立て ─────────────────────────────────────────────
const stages = STAGES.map(
  (s, i) =>
    `<div class="stage ${i === 0 ? 'ok' : 'ng'}"><div class="n">${s.n}</div><h3>${s.t}</h3><p>${s.b}</p><span class="tag">${s.tag}</span></div>`,
).join('');

const causes =
  '<div class="crow head" aria-hidden="true"><div>起きていること（症状）</div><div>構造的な原因</div><div>必要なもの</div></div>' +
  CAUSES.map(
    (c) =>
      `<div class="crow rv"><div class="s" data-h="起きていること">${c.s}</div><div class="c" data-h="構造的な原因">${c.c}</div><div class="n" data-h="必要なもの">${ic('arrow')}${c.n}</div></div>`,
  ).join('');

const checks = CHECKS.map(
  (c) => `<li><label><input type="checkbox" class="sc"><span class="box">${ic('check')}</span><span>${c}</span></label></li>`,
).join('');

const modules = MODULES.map(
  (m) =>
    `<div class="mod rv"><h4><span>${ic(m.icon)}</span>${m.t}</h4><dl><div><dt class="i">入力</dt><dd>${m.i}</dd></div><div><dt class="p">処理</dt><dd>${m.p}</dd></div><div><dt class="o">出力</dt><dd>${m.o}</dd></div></dl></div>`,
).join('');

const split =
  `<div class="srow head"><div class="a">領域</div><div class="hq">${ic('building')}本部が担うこと</div><div class="fc">${ic('user')}加盟者が担うこと</div></div>` +
  SPLIT.map(
    (s) =>
      `<div class="srow rv"><div class="a">${s.a}</div><div class="hq" data-h="本部">${s.hq}</div><div class="fc" data-h="加盟者">${s.fc}</div></div>`,
  ).join('');

const priceRows =
  '<div class="prow head" aria-hidden="true"><div>項目</div><div>金額</div><div>税区分</div><div>含まれるもの・備考</div></div>' +
  PRICE_ROWS.map((p) => {
    const sep = p.amount === '別途';
    const badge = sep ? '' : `<small>${p.tax}</small>`;
    return `<div class="prow${sep ? ' sep' : ''}"><div class="it">${p.item}</div><div class="am">${p.amount}${badge}</div><div class="tx">${p.tax}</div><div class="nt">${p.note}</div></div>`;
  }).join('');

const li = (arr: string[], icon: string) => arr.map((t) => `<li>${ic(icon)}<span>${t}</span></li>`).join('');

const photoSteps = PHOTO_STEPS.map((s, i) => `<li class="${i < 2 ? 'done' : i === 2 ? 'now' : ''}">${s}</li>`).join('');
const questions = QUESTIONS.map((q) => `<li>${q}</li>`).join('');
const decide = DECIDE.map((d) => `<li><b>${d.t}</b><span>${d.b}</span></li>`).join('');
const flow = FLOW.map((f) => `<li class="rv"><h3>${f.t}</h3><p>${f.b}</p></li>`).join('');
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

  // 追従CTA：ヒーローを過ぎたら表示、フォーム表示中は隠す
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

  // セルフチェック：画面上で数えるだけ（送信・保存しない）
  var boxes=document.querySelectorAll('.sc');
  var total=boxes.length;
  function count(){
    var n=0;
    boxes.forEach(function(b){ if(b.checked){n++;} b.closest('label').classList.toggle('on',b.checked); });
    document.getElementById('scCount').textContent=n+' / '+total;
    document.getElementById('scBar').style.width=(total?Math.round(n*100/total):0)+'%';
    var msg=document.getElementById('scMsg');
    if(n===0){msg.textContent='当てはまる項目を選んでください。選んだ内容はどこにも送られず、保存もされません。';}
    else if(n*2<total){msg.textContent='当てはまる項目がある工程は、技術ではなく「仕組みの設計」が詰まりどころになっている可能性があります。次の「仕組み」で、各工程に何が用意されているかを確認できます。';}
    else{msg.textContent='当てはまる項目が多いほど、工程B〜Dの設計が後回しになっている可能性があります。次の「仕組み」と「本部と加盟者の分担」で、どこを仕組みで補えるかを確認してください。';}
  }
  boxes.forEach(function(b){b.addEventListener('change',count);});
  count();

  // 申込種別の切り替え（追従CTA・各ボタンから）
  function setKind(k){
    var r=document.querySelector('input[name="kind"][value="'+k+'"]');
    if(r){r.checked=true;}
    var t=document.getElementById('submitLabel');
    if(t){t.textContent=(k==='consult')?'個別相談を申し込む（モック）':'資料を請求する（モック）';}
  }
  document.querySelectorAll('[data-kind]').forEach(function(a){
    a.addEventListener('click',function(){setKind(a.getAttribute('data-kind'));});
  });
  document.querySelectorAll('input[name="kind"]').forEach(function(r){
    r.addEventListener('change',function(){setKind(r.value);});
  });

  // 管理画面タブ
  var tabs=document.querySelectorAll('[role="tab"]');
  tabs.forEach(function(t){
    t.addEventListener('click',function(){
      tabs.forEach(function(x){x.setAttribute('aria-selected','false');});
      t.setAttribute('aria-selected','true');
      document.querySelectorAll('.tabpanel').forEach(function(p){p.classList.remove('on');});
      var p=document.getElementById(t.getAttribute('aria-controls'));
      if(p){p.classList.add('on');}
    });
  });

  // モック送信：どこにも送らず、入力内容も保存しない
  var modal=document.getElementById('mockModal');
  var form=document.getElementById('mockForm');
  function openModal(){modal.classList.add('open');var b=modal.querySelector('.btn');if(b){b.focus();}}
  function closeModal(){modal.classList.remove('open');}
  form.addEventListener('submit',function(e){e.preventDefault();openModal();});
  document.getElementById('mockSubmit').addEventListener('click',function(){
    var k=document.querySelector('input[name="kind"]:checked');
    var kind=k?k.value:'doc';
    form.reset();
    setKind(kind);
    openModal();
  });
  modal.addEventListener('click',function(e){if(e.target===modal){closeModal();}});
  modal.querySelectorAll('[data-close]').forEach(function(b){b.addEventListener('click',closeModal);});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){closeModal();}});
})();
`;

export const BUYMO_FC_MOCK_HTML = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow, noarchive, nosnippet">
<meta name="googlebot" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#071E24">
<title>【モック】バイモFC 加盟店募集｜車買取フランチャイズ</title>
<meta name="description" content="確認用モック（非公開）。バイモFC 車買取フランチャイズ加盟店募集LP。">
<link rel="icon" href="/favicon.ico">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;900&display=swap">
<style>${css}</style>
</head>
<body>

<div class="mockbar" role="note"><b>確認用モック</b>（非公開・検索対象外）｜画面・文言は確認用です。フォームは送信されません。</div>

<header class="hd">
  <div class="wrap">
    <a class="brand" href="#top" aria-label="バイモFC トップへ"><img src="/brand/buymo-logo-white.png" alt="BUYMO" width="104" height="26"><span class="fc">FC</span></a>
    <nav class="nav" aria-label="ページ内">
      <a href="#issues">課題の構造</a><a href="#system">仕組み</a><a href="#leads">集客</a><a href="#roles">分担</a><a href="#price">費用</a><a href="#judge">判断材料</a><a href="#faq">よくある質問</a>
    </nav>
    <div class="hd-cta">
      <a class="btn btn-line btn-sm" href="#apply" data-kind="consult">個別相談</a>
      <a class="btn btn-gold btn-sm" href="#apply" data-kind="doc">資料請求</a>
    </div>
  </div>
</header>

<main>
<section class="hero" id="top" aria-labelledby="hero-h">
  <div class="wrap">
    <figure class="hero-photo">
      <img src="/images/buymo/hero-premium.webp" alt="夕暮れの店舗の前に停まる大型SUV（イメージ）" width="1672" height="941" fetchpriority="high" decoding="async">
      <span class="tag">${ic('car')}車買取フランチャイズ</span>
      <figcaption class="credit">写真はイメージです</figcaption>
    </figure>
    <div class="hero-txt">
      <span class="eyebrow">バイモFC｜車買取フランチャイズ 加盟店募集</span>
      <h1 id="hero-h">作る力はある。<br>足りないのは、<br><em>売れる仕組み</em>の<span class="nw">設計図。</span></h1>
      <p class="lead">バイモFCは、車買取の「受付→査定→契約→管理」を、手順の決まった仕組みとして提供する加盟店制度です。何が用意されていて、何を自分が担い、いくらかかるのか。判断に必要な情報を、図と表で示します。</p>
      <ul class="chips">
        <li>${ic('layers')}入力→処理→出力で仕組みを説明</li>
        <li>${ic('users')}本部と加盟者の分担を明示</li>
        <li>${ic('calc')}費用を表で掲示</li>
      </ul>
      <div class="cta-row">
        <a class="btn btn-gold btn-lg" href="#apply" data-kind="doc">${ic('file')}資料を請求する</a>
        <a class="btn btn-line btn-lg" href="#apply" data-kind="consult">${ic('users')}個別相談をする</a>
      </div>
      <p class="fine">※出品料・成約手数料は別途です。金額は資料請求・ご相談の際にご案内します。</p>
    </div>

    <div class="sys" role="img" aria-label="仕組みの全体像：チャット査定・AI電話受付・案件の配分から入り、写真撮影フロー・査定・契約で処理し、案件の記録・口コミ・会計が残る。土台は加盟専用LINE教育・研修・本部サポート。">
      <span class="cap">仕組みの全体像</span>
      <div class="sys-grid">
        <div class="sys-col"><h3>INPUT</h3><ul><li>${ic('chat')}チャット査定</li><li>${ic('phone')}AI電話受付</li><li>${ic('share')}案件の配分</li></ul></div>
        <div class="sys-arrow">${ic('arrow')}</div>
        <div class="sys-col"><h3>PROCESS</h3><ul><li>${ic('camera')}写真撮影フロー</li><li>${ic('search')}査定</li><li>${ic('file')}契約</li></ul></div>
        <div class="sys-arrow">${ic('arrow')}</div>
        <div class="sys-col"><h3>OUTPUT</h3><ul><li>${ic('board')}案件の記録</li><li>${ic('star')}口コミ</li><li>${ic('calc')}会計</li></ul></div>
      </div>
      <div class="sys-base">${ic('learn')}<span><b>BASE</b>加盟専用LINE教育・研修・本部サポート</span></div>
    </div>
  </div>
</section>

<section class="sec alt" id="issues" aria-labelledby="issues-h">
  <div class="wrap">
    <div class="sh">
      <span class="kicker"><span class="no">01</span>課題の構造</span>
      <h2 id="issues-h">技術も商品もある。<br><span class="ib">それでも事業が止まるのは、</span><span class="ib">「作る」の後ろの工程です。</span></h2>
      <p>事業を工程に分けると、詰まりどころが見えてきます。技術・商品をつくる工程Aに力を注ぐほど、問い合わせを生み、契約につなげ、運営を回し続ける工程B〜Dの設計は後回しになりがちです。</p>
    </div>
    <figure class="ban">
      <img src="/mock/buymo-fc/issue-banner.svg" alt="図：止まるのは「作る」の後ろ。工程Aの「作る」は進んでいるが、その先の工程B・C・Dのゲートは後回しになりやすい。" width="960" height="400" loading="lazy" decoding="async">
    </figure>
    <div class="stages rv">${stages}</div>
    <div class="stage-legend"><span><i style="background:var(--mintbg);border:1px solid #a7e4db"></i>力を入れやすい工程</span><span><i style="background:var(--goldbg);border:1px solid #efd99a"></i>設計が後回しになりやすい工程</span></div>

    <h3 class="sub-h">${ic('search')}症状から、原因の構造をたどる</h3>
    <p class="sub-p">表に出ている症状の多くは、個人の努力不足ではなく「仕組みが定義されていない」ことから起きています。</p>
    <div class="ctable">${causes}</div>
  </div>
</section>

<section class="sec" id="check" aria-labelledby="check-h">
  <div class="wrap affin">
    <div class="story">
      <div class="sh" style="margin-bottom:18px">
        <span class="kicker"><span class="no">02</span>セルフチェック</span>
        <h2 id="check-h"><span class="ib">作ることに</span><span class="ib">集中するほど、</span><span class="ib">売る仕組みは</span><span class="ib">後回しになる。</span></h2>
      </div>
      <p>「良いものをつくれば伝わる」。技術に向き合ってきた人ほど、自然にそう考えます。品質の改善には終わりがなく、集客や業務の手順づくりは、いつも「あとで」に回りがちです。</p>
      <p class="muted">それは能力の問題ではなく、時間の配分と設計の順番の問題です。まずは、いまの状況を点検してみてください。</p>
      <figure class="photo">
        <img src="/hero-seminar.jpg" alt="窓際の机でノートパソコンに向かって作業する人（イメージ）" width="1376" height="768" loading="lazy" decoding="async">
        <figcaption>写真はイメージです</figcaption>
      </figure>
      <div class="loop">
        <h3>${ic('alert')}よくある進み方</h3>
        <ol>
          <li>品質を上げることに時間を使う</li>
          <li>問い合わせの入口や手順は「あとで」に回す</li>
          <li>問い合わせが安定せず、対応もその都度になる</li>
          <li>不安から、さらに品質の改善に時間を使う</li>
        </ol>
        <p class="back">${ic('arrow')}1に戻り、同じ流れをくり返す</p>
      </div>
    </div>
    <div class="chk rv" role="group" aria-labelledby="chk-h">
      <h3 id="chk-h">当てはまるものを選んでください</h3>
      <p class="hint">画面上で数えるだけです。選んだ内容は送信・保存されません。</p>
      <ul>${checks}</ul>
      <div class="result" aria-live="polite">
        <span class="cnt">当てはまる項目：<span id="scCount">0 / ${CHECKS.length}</span></span>
        <div class="meter"><i id="scBar"></i></div>
        <p id="scMsg"></p>
      </div>
    </div>
  </div>
</section>

<section class="sec alt" id="system" aria-labelledby="system-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker"><span class="no">03</span>仕組み</span>
      <h2 id="system-h"><span class="ib">受付から管理までを、</span><span class="ib">入力→処理→出力で定義する</span></h2>
      <p>バイモFCが提供するのは、工程B〜Dを回すための仕組みです。何が入り、どう処理され、何が残るのかを示します。</p>
    </div>
    <figure class="ban">
      <img src="/mock/buymo-fc/system-screens.svg" alt="画面イメージ：受付→査定→契約→管理。チャット査定・写真撮影フロー・AI電話受付・案件の管理を、パソコンとスマートフォンの画面で扱い、記録は一か所に残る。" width="960" height="520" loading="lazy" decoding="async">
      <figcaption>画面は開発中のイメージです。表示項目・名称は変更になる場合があります。</figcaption>
    </figure>

    <div class="pipe rv">
      <div class="pcol">
        <div class="ph"><b>入力</b><span>問い合わせ・案件が入る</span></div>
        <ul>
          <li>${ic('chat')}<span><strong>チャット査定</strong><small>お客さまがチャットで査定を相談</small></span></li>
          <li>${ic('phone')}<span><strong>AI電話受付</strong><small>対応できないときの着信を受付</small></span></li>
          <li>${ic('share')}<span><strong>本部からの案件の配分</strong><small>本部に寄せられた買取のご相談</small></span></li>
        </ul>
      </div>
      <div class="parrow">${ic('arrow')}</div>
      <div class="pcol proc">
        <div class="ph"><b>処理</b><span>決まった手順で進める</span></div>
        <ul class="seq">
          <li><span><strong>情報の聞き取り</strong><small>車種・年式・走行距離・状態・連絡先</small></span></li>
          <li><span><strong>写真撮影フロー</strong><small>1画面1カットのガイドで9カットを順に撮影</small></span></li>
          <li><span><strong>査定・お客さまへの説明</strong><small>加盟店が実施</small></span></li>
          <li><span><strong>契約手続き</strong><small>加盟店が実施</small></span></li>
        </ul>
      </div>
      <div class="parrow">${ic('arrow')}</div>
      <div class="pcol">
        <div class="ph"><b>出力</b><span>記録が一か所に残る</span></div>
        <ul>
          <li>${ic('board')}<span><strong>案件の進み具合</strong><small>受付から完了までの段階</small></span></li>
          <li>${ic('file')}<span><strong>契約の状況</strong><small>書類・締結の状況</small></span></li>
          <li>${ic('star')}<span><strong>口コミ</strong><small>お客さまの声の依頼・確認</small></span></li>
          <li>${ic('calc')}<span><strong>会計</strong><small>入出金の記録・確認</small></span></li>
        </ul>
      </div>
    </div>
    <div class="pbase rv"><b>土台</b><ul><li>${ic('bubble')}加盟専用LINE教育</li><li>${ic('learn')}本部研修</li><li>${ic('up')}優先表示</li><li>${ic('share')}買取案件の配分</li></ul></div>

    <h3 class="sub-h">${ic('layers')}構成要素ごとの入力・処理・出力</h3>
    <p class="sub-p">5つの仕組みを、それぞれ何を受け取り、何を返すかで整理しています。</p>
    <div class="mods">${modules}</div>

    <div class="views">
      <div class="panel rv">
        <span class="cap">画面イメージ</span>
        <h4>写真撮影フロー（9カットを順番に）</h4>
        <div class="shoot">
          <div class="cam" aria-hidden="true">
            <div class="vf"><div class="tag"><b>3 / 9</b><span>左側面</span></div>${CAR_SIDE}</div>
            <div class="ctl"><span class="shutter"></span></div>
          </div>
          <ol class="steps9" aria-label="撮影カットの順番">${photoSteps}</ol>
        </div>
      </div>
      <div class="panel rv">
        <span class="cap">画面イメージ</span>
        <h4>案件・契約・口コミ・会計の管理</h4>
        <div class="tabs" role="tablist" aria-label="管理画面のタブ">
          <button type="button" role="tab" aria-selected="true" aria-controls="tp-case" id="tb-case">案件</button>
          <button type="button" role="tab" aria-selected="false" aria-controls="tp-contract" id="tb-contract">契約</button>
          <button type="button" role="tab" aria-selected="false" aria-controls="tp-review" id="tb-review">口コミ</button>
          <button type="button" role="tab" aria-selected="false" aria-controls="tp-acc" id="tb-acc">会計</button>
        </div>
        <div class="tabpanel on" id="tp-case" role="tabpanel" aria-labelledby="tb-case">
          <div class="kanban">
            <div class="col"><h5>受付</h5><div class="tk"><i></i><i></i><i></i></div><div class="tk"><i></i><i></i><i></i></div></div>
            <div class="col"><h5>査定中</h5><div class="tk"><i></i><i></i><i></i></div></div>
            <div class="col"><h5>契約</h5><div class="tk"><i></i><i></i><i></i></div></div>
            <div class="col"><h5>完了</h5><div class="tk"><i></i><i></i><i></i></div></div>
          </div>
        </div>
        <div class="tabpanel" id="tp-contract" role="tabpanel" aria-labelledby="tb-contract">
          <div class="list">
            <div class="li">${ic('file')}<div class="grow"><i></i><i></i></div><span class="pill">締結済み</span></div>
            <div class="li">${ic('file')}<div class="grow"><i></i><i></i></div><span class="pill w">書類待ち</span></div>
          </div>
        </div>
        <div class="tabpanel" id="tp-review" role="tabpanel" aria-labelledby="tb-review">
          <div class="list">
            <div class="li">${ic('star')}<div class="grow"><i></i><i></i></div><span class="pill w">依頼済み</span></div>
            <div class="li">${ic('star')}<div class="grow"><i></i><i></i></div><span class="pill">確認済み</span></div>
          </div>
        </div>
        <div class="tabpanel" id="tp-acc" role="tabpanel" aria-labelledby="tb-acc">
          <div class="list">
            <div class="li">${ic('calc')}<div class="grow"><i></i><i></i></div><span class="pill">入金確認</span></div>
            <div class="li">${ic('calc')}<div class="grow"><i></i><i></i></div><span class="pill w">支払予定</span></div>
          </div>
        </div>
        <p class="note">※画面は開発中のイメージです。表示項目・名称は変更になる場合があります。</p>
      </div>
    </div>
  </div>
</section>

<section class="sec dark leads" id="leads" aria-labelledby="leads-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker"><span class="no">04</span>集客の方法</span>
      <h2 id="leads-h"><span class="ib">本部がつくる2つの接点から、</span><span class="ib">査定・相談につなげる</span></h2>
      <p>仕組みの「入力」にあたる、問い合わせ・案件の入口です。本部が用意する2つの方法で、査定や相談の接点づくりを目指します。</p>
    </div>
    <figure class="ban">
      <img src="/mock/buymo-fc/leads-banner.svg" alt="図：本部専用の査定案件と、本部の広告案件の2つの接点から、本部を経て加盟者へ。加盟者が査定・相談に対応する。" width="960" height="360" loading="lazy" decoding="async">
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
        <div class="lm-h"><span class="lm-ic">${ic('megaphone')}</span><div><span class="lm-no">方法 2</span><h3 id="lm2-h">本部の広告案件から</h3></div></div>
        <p class="lm-lead">本部の広告案件を接点に、広告を見た方からの問い合わせ・査定のご希望を、加盟者への相談につなげる方法です。</p>
        <ol class="lm-flow" aria-label="方法2の流れ">
          <li><span class="k pt">接点</span><span><strong><span class="ib">広告を見た方からの</span><span class="ib">問い合わせ・査定のご希望</span></strong><small>本部の広告案件をきっかけに寄せられます</small></span></li>
          <li><span class="k hq">本部</span><span><strong><span class="ib">広告の運用と、</span><span class="ib">問い合わせの受付・確認</span></strong><small>エリアや対応状況に応じて、加盟者へお渡しします</small></span></li>
          <li><span class="k fc">加盟者</span><span><strong>相談への連絡・聞き取り</strong><small>お渡しされた相談に連絡し、車の情報を確認します</small></span></li>
          <li><span class="k go">査定・相談</span><span><strong>査定とお客さまへの説明</strong><small>ご納得いただけた場合に、契約の手続きへ進みます</small></span></li>
        </ol>
        <div class="lm-chk"><b>${ic('help')}資料請求・相談で確認すること</b><ul><li>広告の媒体・内容</li><li>配分の条件</li><li>対象エリア</li><li>費用の扱い</li></ul></div>
      </article>
    </div>
    <p class="note">※どちらの方法も、集客や案件の獲得、案件の件数・時期・収益をお約束するものではありません。配分の条件・対象エリア・費用の扱い・広告の媒体や内容は、このページでは定めていません。詳細は資料請求・相談で確認してください。</p>
  </div>
</section>

<section class="sec" id="roles" aria-labelledby="roles-h">
  <div class="wrap">
    <div class="sh">
      <span class="kicker"><span class="no">05</span>本部と加盟者の分担</span>
      <h2 id="roles-h"><span class="ib">仕組みは本部が用意し、</span><span class="ib">お客さま対応は加盟者が担う</span></h2>
      <p>加盟すればすべてを任せられる、という制度ではありません。誰が何を担うのかを、領域ごとに分けて示します。</p>
    </div>
    <figure class="ban">
      <img src="/mock/buymo-fc/roles-banner.svg" alt="図：本部は仕組みを用意し、仕組み・教育・案件の配分を加盟者へ。加盟者はお客さま対応を担う。分担は契約で確認。" width="960" height="420" loading="lazy" decoding="async">
    </figure>
    <div class="split">${split}</div>
    <h3 class="duo-h">${ic('users')}加盟者が担う業務のイメージ</h3>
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
    <p class="note">※分担の詳細は契約内容によります。資料請求・ご相談の際にご案内します。買取案件の配分は、件数・時期・収益をお約束するものではありません。</p>
  </div>
</section>

<section class="sec alt" id="price" aria-labelledby="price-h">
  <div class="wrap">
    <figure class="band">
      <img src="/mock/buymo-fc/price-band.svg" alt="費用の見方：金額・含まれるもの・別途費用" width="960" height="260" loading="lazy" decoding="async">
    </figure>
    <div class="sh">
      <span class="kicker"><span class="no">06</span>費用と含まれるもの</span>
      <h2 id="price-h">費用は、表のとおりです</h2>
      <p>決まっている金額はそのまま掲示し、ここで金額を示していない費用は「別途」と明記しています。</p>
    </div>
    <div class="ptable rv" aria-label="料金表">${priceRows}</div>
    <div class="incl">
      <div class="ibox in rv"><h4><i style="background:var(--teal)"></i>加盟後に利用できる仕組み・サポート</h4><ul>${li(INCLUDED, 'check')}</ul></div>
      <div class="ibox sep rv"><h4><i style="background:var(--gold)"></i>別途かかる費用</h4><ul>${li(SEPARATE, 'alert')}</ul></div>
      <div class="ibox cf rv"><h4><i style="background:#9db3af"></i>資料・相談で確認する項目</h4><ul>${li(CONFIRM, 'help')}</ul></div>
    </div>
    <ul class="pnotes">
      <li>月額の内訳として本ページに記載しているのは「システム料22,000円を含む」ことのみです。月額の詳細は資料請求・ご相談の際にご案内します。</li>
      <li>本ページは確認用モックです。正式な条件は契約書・資料の記載が優先します。</li>
    </ul>
  </div>
</section>

<section class="sec" id="judge" aria-labelledby="judge-h">
  <div class="wrap">
    <div class="sh">
      <span class="kicker"><span class="no">07</span>判断材料</span>
      <h2 id="judge-h"><span class="ib">向いている人、</span><span class="ib">向いていない人</span></h2>
      <p>合わない方に加盟をおすすめすることはしません。判断の材料として、正直に分けて示します。</p>
    </div>
    <figure class="wide">
      <img src="/images/kaitori/blog/takaku-uru-consult.webp" alt="スマートフォンの画面を一緒に見ながら話す3人（イメージ）" width="1264" height="848" loading="lazy" decoding="async">
      <figcaption><b>判断材料をそろえてから、決める</b><span>写真はイメージです</span></figcaption>
    </figure>
    <div class="fitcmp">
      <div class="fbox yes rv"><h3><span>${ic('check')}</span>向いている人</h3><ul>${li(FIT_YES, 'check')}</ul></div>
      <div class="fbox no rv"><h3><span>${ic('close')}</span>向いていない人</h3><ul>${li(FIT_NO, 'minus')}</ul></div>
    </div>
    <div class="judge">
      <div class="qbox rv">
        <h3>${ic('help')}資料・相談で確認すべき質問</h3>
        <p class="hint">個別相談にそのまま持ち込めます。</p>
        <ol class="qlist">${questions}</ol>
      </div>
      <div class="qbox rv">
        <h3>${ic('layers')}検討の進め方</h3>
        <p class="hint">急いで決める必要はありません。順番に確かめてください。</p>
        <ol class="dsteps">${decide}</ol>
      </div>
    </div>
  </div>
</section>

<section class="sec alt" id="faq" aria-labelledby="faq-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker"><span class="no">08</span>よくある質問</span>
      <h2 id="faq-h">よくある質問</h2>
    </div>
    <div class="faq">${faq}</div>
  </div>
</section>

<section class="ctaban" aria-labelledby="ctaban-h">
  <img class="bg" src="/images/buymo/buy-card.webp" alt="住宅の前に停まるシルバーのミニバン（イメージ）" width="1448" height="998" loading="lazy" decoding="async">
  <div class="wrap">
    <div class="in">
      <span class="k">資料請求・個別相談</span>
      <h2 id="ctaban-h">条件は、資料と相談で確かめる</h2>
      <p>仕組み・分担・費用を、資料と個別相談でご確認いただけます。資料請求・相談は、加盟の申し込みではありません。</p>
      <div class="cta-row">
        <a class="btn btn-gold btn-lg" href="#apply" data-kind="doc">${ic('file')}資料を請求する</a>
        <a class="btn btn-line btn-lg" href="#apply" data-kind="consult">${ic('users')}個別相談をする</a>
      </div>
    </div>
  </div>
  <span class="credit">写真はイメージです</span>
</section>

<section class="sec dark" id="apply" aria-labelledby="apply-h">
  <div class="wrap">
    <figure class="ban">
      <img src="/mock/buymo-fc/flow-banner.svg" alt="図：資料請求から開業までの7ステップ。1 資料請求・相談から、7 開業まで。各ステップの内容は下の一覧のとおり。" width="960" height="380" loading="lazy" decoding="async">
    </figure>
  </div>
  <div class="wrap ctabox">
    <div>
      <div class="sh">
        <span class="kicker"><span class="no">09</span>資料請求・個別相談</span>
        <h2 id="apply-h"><span class="ib">まずは、条件を</span><span class="ib">資料で確かめる</span></h2>
        <p>資料請求・相談は、加盟の申し込みではありません。お申し込みのあとは、次の順番で進みます。</p>
      </div>
      <ol class="flow">${flow}</ol>
    </div>

    <form class="form" id="mockForm" novalidate autocomplete="off" aria-describedby="mockNote">
      <div class="mocknote" id="mockNote">${ic('alert')}<div><b>モックのため送信されません。</b>入力内容はどこにも送られず、保存もされません。</div></div>
      <fieldset style="border:0;margin:0;padding:0">
        <legend class="sr">お申し込みの種類</legend>
        <div class="seg">
          <label><input type="radio" name="kind" value="doc" checked><span>${ic('file')}資料請求</span></label>
          <label><input type="radio" name="kind" value="consult"><span>${ic('users')}個別相談</span></label>
        </div>
      </fieldset>
      <div class="fg two">
        <div class="fld"><label for="f-name">お名前<span class="rq">必須</span></label><input id="f-name" type="text" placeholder="例）山田 太郎" autocomplete="off"></div>
        <div class="fld"><label for="f-company">会社名・屋号</label><input id="f-company" type="text" placeholder="例）〇〇テクノロジー" autocomplete="off"></div>
        <div class="fld"><label for="f-tel">電話番号<span class="rq">必須</span></label><input id="f-tel" type="tel" inputmode="tel" placeholder="例）090-0000-0000" autocomplete="off"></div>
        <div class="fld"><label for="f-mail">メールアドレス<span class="rq">必須</span></label><input id="f-mail" type="email" inputmode="email" placeholder="例）name@example.com" autocomplete="off"></div>
        <div class="fld"><label for="f-area">開業希望エリア</label><input id="f-area" type="text" placeholder="例）福島県いわき市" autocomplete="off"></div>
        <div class="fld"><label for="f-type">現在のご状況</label>
          <select id="f-type"><option>選択してください</option><option>起業を検討している（会社員・技術職など）</option><option>技術系の事業をすでに営んでいる</option><option>自動車関連の事業を営んでいる</option><option>その他</option></select>
        </div>
      </div>
      <div class="fg" style="margin-top:14px">
        <div class="fld"><label for="f-msg">確認したいこと</label><textarea id="f-msg" placeholder="「確認すべき質問」から気になるものを書いていただけます" autocomplete="off"></textarea></div>
      </div>
      <button type="button" class="btn btn-gold btn-lg submit" id="mockSubmit">${ic('arrow')}<span id="submitLabel">資料を請求する（モック）</span></button>
      <p class="tiny">※確認用モックです。ボタンを押しても送信されません。</p>
    </form>
  </div>
</section>
</main>

<footer class="ft-site">
  <div class="wrap">
    <a class="brand" href="#top"><img src="/brand/buymo-logo-white.png" alt="BUYMO" width="88" height="22"><span class="fc">FC</span></a>
    <p>バイモFC 車買取フランチャイズ加盟店募集（確認用モック・非公開）</p>
    <p>運営：合同会社アイズ</p>
  </div>
</footer>

<div class="sticky" id="sticky" aria-label="お申し込み">
  <a class="btn btn-gold" href="#apply" data-kind="doc">${ic('file')}資料請求</a>
  <a class="btn btn-teal" href="#apply" data-kind="consult">${ic('users')}個別相談</a>
</div>

<div class="modal" id="mockModal" role="dialog" aria-modal="true" aria-labelledby="mm-h">
  <div class="box">
    <button type="button" class="x" data-close aria-label="閉じる">${ic('close')}</button>
    <div class="big">${ic('alert')}</div>
    <h3 id="mm-h">これは確認用モックです</h3>
    <p>実際の送信は行われません。入力内容はどこにも送られず、保存もされていません（入力欄は空に戻しました）。</p>
    <button type="button" class="btn btn-teal btn-lg" data-close style="width:100%">閉じる</button>
  </div>
</div>

<script>${script}</script>
</body>
</html>`;
