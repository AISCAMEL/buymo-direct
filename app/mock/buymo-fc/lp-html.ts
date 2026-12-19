// バイモFC（車買取FC加盟店募集）単体LP — 確認用モックのHTML。
// route.ts から単体のHTMLとして返す（サイト共通のレイアウトは通さない）。
// 注意：
// - 他サービスの説明、根拠のない数字や断定表現は入れない（禁止語は tests/mock-buymo-fc.test.ts で確認）。
// - 料金は確定条件のみ（加盟金・保証金・月額）。出品料・成約手数料は金額を書かない。
// - フォームは送信しない（action なし・ボタンは type="button"・送信時はモックである旨を表示）。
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
  calc: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>',
  clip: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
  store: '<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 6-10 7L2 6"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
};

function ic(name: string, cls = 'ic'): string {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ''}</svg>`;
}

// 車の側面シルエット（撮影ガイド用の枠線）
const CAR_SIDE =
  '<svg class="car-guide" viewBox="0 0 240 110" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M14 78c0-10 4-16 14-18l30-6 26-22c6-5 13-7 21-7h46c9 0 17 4 23 10l20 20 24 4c10 2 16 8 16 17v6c0 4-3 6-6 6h-16"/><path d="M14 78v6c0 3 2 4 5 4h21"/><path d="M78 88h88"/><circle cx="58" cy="88" r="16"/><circle cx="186" cy="88" r="16"/><path d="M92 54l20-22h36l22 22z"/><path d="M130 32v22"/></svg>';

const PROBLEMS = [
  { icon: 'users', t: '集客が安定しない', b: '紹介や店頭だけに頼り、問い合わせの波が読めない。' },
  { icon: 'camera', t: '査定の品質が人によってばらつく', b: '写真の撮り方・確認項目がそろわず、やり直しが起きる。' },
  { icon: 'phone', t: '電話の取りこぼし', b: '作業中・営業時間外の着信に出られず、折り返しも漏れがち。' },
  { icon: 'board', t: '案件・契約・会計がバラバラ', b: '紙・表計算・チャットに情報が散らばり、状況が追えない。' },
  { icon: 'learn', t: '何から学べばよいかわからない', b: '開業希望でも、査定・契約・手続きの流れを体系立てて学ぶ場がない。' },
];

const FITS = [
  { icon: 'store', t: '中古車販売店・買取店', b: '買取の入口と業務の仕組みを強化したい事業者さま' },
  { icon: 'wrench', t: '整備・板金・自動車関連の事業者', b: '本業のお客さまとの接点を、車買取にも広げたい方' },
  { icon: 'flag', t: '車買取での開業・独立を考えている方', b: '研修と本部サポートを受けながら始めたい方' },
  { icon: 'shield', t: '仕組みで店を運営したい方', b: '査定・受付・管理を、属人化させずにそろえたい方' },
];

const PHOTO_STEPS = ['フロント', 'リア', '左側面', '右側面', '室内（前席）', '室内（後席）', 'メーター', 'エンジンルーム', 'キズ・へこみ'];

const FLOW = [
  { t: '資料請求・ご相談', b: 'フォームから資料請求、または個別相談をお申し込みください。' },
  { t: '個別説明', b: '事業内容・ご希望のエリア・体制をうかがい、FCの仕組みと条件をご説明します。' },
  { t: '加盟審査', b: '事業者情報や必要書類を確認します。' },
  { t: 'ご契約', b: '契約内容・料金・保証金の取り扱いをご確認のうえ、加盟契約を締結します。' },
  { t: '研修', b: '加盟専用LINEの教育コンテンツと本部研修で、査定・受付・契約・管理の流れを学びます。' },
  { t: '開業準備', b: '管理システムのアカウント発行、チャット査定・AI電話受付などの設定を行います。' },
  { t: '開業', b: '買取案件の受付を開始。開業後も本部がサポートします。' },
];

const FAQ = [
  { q: '車買取の経験がなくても加盟できますか？', a: '加盟専用LINEでの教育と本部研修で、査定・受付・契約・管理の流れを学べる体制を用意しています。加盟の可否は審査のうえでご案内します。' },
  { q: '既に自動車関連の事業をしていても加盟できますか？', a: '販売・整備・板金などの事業者さまからのご相談も受け付けています。現在の事業との組み合わせ方は個別相談でうかがいます。' },
  { q: '加盟金・保証金・月額以外にかかる費用はありますか？', a: '出品料・成約手数料が別途かかります。金額は資料請求・ご相談の際にご案内します。そのほか開業に必要な設備・体制についても、資料と個別説明でご案内します。' },
  { q: '月額55,000円（税別）には何が含まれますか？', a: '月額にはシステム料22,000円が含まれます。月額の詳細は資料請求・ご相談の際にご案内します。' },
  { q: '保証金はどのような扱いになりますか？', a: '保証金は100,000円（税込）です。取り扱いの詳細は、資料と契約内容でご確認いただけます。' },
  { q: '買取案件の配分は必ず受けられますか？', a: '本部に寄せられた買取のご相談を、エリアや対応状況に応じて加盟店へお渡しします。配分の件数や時期、収益をお約束するものではありません。' },
  { q: '優先表示とは何ですか？', a: '本部の集客導線で、エリアの加盟店として優先的にご案内する仕組みです。表示の条件は資料でご案内します。' },
  { q: '開業までどれくらいかかりますか？', a: '審査・契約・研修・準備の進み具合によって異なります。目安は個別相談でご案内します。' },
];

const SUPPORT = [
  { icon: 'share', t: '買取案件の配分', b: '本部に寄せられた買取のご相談を、エリアや対応状況に応じて加盟店へお渡しします。' },
  { icon: 'learn', t: '研修', b: '開業前の研修に加え、開業後も加盟専用LINEで学び直し・最新情報の受け取りができます。' },
  { icon: 'up', t: '優先表示', b: '本部の集客導線で、エリアの加盟店として優先的にご案内します。' },
];

const PRICES = [
  { label: '加盟金', price: '550,000', unit: '円', tax: '税別', note: 'お支払い方法などの詳細は資料でご案内します。' },
  { label: '保証金', price: '100,000', unit: '円', tax: '税込', note: '取り扱いの詳細は資料・契約内容でご案内します。' },
  { label: '月額', price: '55,000', unit: '円', tax: '税別', note: 'システム料22,000円を含みます。' },
];

const css = `
:root{
  --ink:#0f1f24;--muted:#4b5f66;--line:#dbe5e3;--bg:#f6faf9;
  --navy:#071e24;--navy2:#0a2c34;--navy3:#0c3a44;--teal:#0f766e;--teal2:#0b5a54;
  --mint:#2de1bc;--mint2:#14b8a6;--mintbg:#e6faf6;--gold:#d4a017;--goldbg:#fbf3dc;--goldink:#2e2408;
  --r:18px;--shadow:0 10px 30px rgba(7,30,36,.10);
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
.nav{display:none;margin-left:auto;gap:22px}
.nav a{color:rgba(255,255,255,.82);text-decoration:none;font-size:14px;font-weight:700}
.nav a:hover{color:#fff}
.hd-cta{margin-left:auto;display:flex;gap:8px}
@media(min-width:900px){.nav{display:flex}.hd-cta{margin-left:8px}}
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
.hero{position:relative;overflow:hidden;background:radial-gradient(1100px 520px at 85% -10%,rgba(45,225,188,.20),transparent 60%),linear-gradient(160deg,var(--navy) 0%,var(--navy2) 55%,var(--navy3) 100%);color:#fff}
.hero:before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);background-size:44px 44px;mask-image:linear-gradient(to bottom,#000 30%,transparent)}
.hero .wrap{position:relative;display:grid;gap:40px;padding-top:48px;padding-bottom:56px}
@media(min-width:900px){.hero .wrap{grid-template-columns:1.1fr .9fr;align-items:center;padding-top:80px;padding-bottom:96px}}
.eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:900;letter-spacing:.14em;color:var(--mint)}
.eyebrow:before{content:"";width:22px;height:2px;background:var(--mint)}
.hero h1{font-size:clamp(32px,7.4vw,56px);line-height:1.28;margin:14px 0 18px;font-weight:900;letter-spacing:.01em}
.hero h1 em{font-style:normal;color:var(--mint)}
.hero .lead{font-size:clamp(15.5px,2.2vw,18px);color:rgba(255,255,255,.86);margin:0 0 26px;max-width:36em}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 30px;padding:0;list-style:none}
.chips li{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:700;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:6px 12px}
.chips .ic{width:16px;height:16px;color:var(--mint)}
.cta-row{display:flex;flex-wrap:wrap;gap:12px}
.cta-row .btn{flex:1 1 220px}
@media(min-width:560px){.cta-row .btn{flex:0 0 auto}}
.hero .fine{font-size:12px;color:rgba(255,255,255,.6);margin-top:16px}

/* ヒーローの画面イメージ */
.stage{position:relative;max-width:420px;margin:0 auto;width:100%}
.phone{position:relative;margin:0 auto;width:min(290px,78vw);aspect-ratio:9/18.5;background:#0b1316;border-radius:38px;padding:12px;box-shadow:0 30px 80px rgba(0,0,0,.45),inset 0 0 0 2px rgba(255,255,255,.08)}
.phone .screen{height:100%;border-radius:28px;background:#f3f7f6;overflow:hidden;display:flex;flex-direction:column;color:var(--ink)}
.phone .bar{background:var(--teal);color:#fff;font-size:12px;font-weight:900;padding:14px 14px 10px;display:flex;align-items:center;gap:8px}
.phone .bar .dot{width:26px;height:26px;border-radius:50%;background:rgba(255,255,255,.2);display:grid;place-items:center}
.phone .bar .dot .ic{width:15px;height:15px}
.msgs{flex:1;padding:12px 10px;display:flex;flex-direction:column;gap:8px;font-size:11.5px;line-height:1.55}
.m{max-width:82%;padding:8px 10px;border-radius:14px;box-shadow:0 1px 2px rgba(0,0,0,.05)}
.m.c{align-self:flex-end;background:var(--teal);color:#fff;border-bottom-right-radius:4px}
.m.s{align-self:flex-start;background:#fff;border-bottom-left-radius:4px}
.m.ph{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;background:transparent;box-shadow:none;padding:0;align-self:flex-end;width:62%}
.m.ph span{aspect-ratio:4/3;border-radius:6px;background:linear-gradient(135deg,#bcd7d1,#8fb9b0)}
.typing{display:flex;gap:4px;padding:10px 12px}
.typing i{width:6px;height:6px;border-radius:50%;background:#9fb4b0;animation:blink 1.2s infinite}
.typing i:nth-child(2){animation-delay:.2s}.typing i:nth-child(3){animation-delay:.4s}
@keyframes blink{0%,80%,100%{opacity:.3}40%{opacity:1}}
.float{position:absolute;background:#fff;color:var(--ink);border-radius:14px;box-shadow:0 16px 40px rgba(0,0,0,.28);padding:10px 12px;font-size:12px;line-height:1.5;display:flex;gap:8px;align-items:flex-start;width:200px}
.float .ic{width:18px;height:18px;color:var(--teal);margin-top:1px}
.float b{display:block;font-size:12px}
.float small{color:var(--muted);font-size:11px}
.f1{left:-6px;bottom:27%}
.f2{right:-6px;bottom:8%}
@media(max-width:420px){.float{width:184px}}
.mock-label{position:absolute;right:4px;top:-24px;font-size:10.5px;color:rgba(255,255,255,.55)}

/* セクション共通 */
section{scroll-margin-top:72px}
.sec{padding:72px 0}
@media(min-width:900px){.sec{padding:104px 0}}
.sec.alt{background:var(--bg)}
.sec.dark{background:linear-gradient(160deg,var(--navy),var(--navy3));color:#fff}
.sh{max-width:760px;margin:0 0 40px}
.sh.center{margin-left:auto;margin-right:auto;text-align:center}
.kicker{display:inline-block;font-size:12.5px;font-weight:900;letter-spacing:.16em;color:var(--teal);margin-bottom:10px}
.dark .kicker{color:var(--mint)}
.sh h2{font-size:clamp(25px,4.6vw,38px);line-height:1.42;margin:0 0 14px;font-weight:900;text-wrap:balance}
h3,.answer strong{text-wrap:balance}
.sh p{margin:0;color:var(--muted);font-size:clamp(15px,2vw,17px)}
.dark .sh p{color:rgba(255,255,255,.78)}

/* 課題 */
.probs{display:grid;gap:14px}
@media(min-width:700px){.probs{grid-template-columns:repeat(2,1fr)}}
@media(min-width:1000px){.probs{grid-template-columns:repeat(3,1fr)}}
.prob{display:flex;gap:14px;background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:18px 18px}
.prob .badge{flex:none;width:44px;height:44px;border-radius:12px;background:#fdecec;color:#b42318;display:grid;place-items:center}
.prob h3{font-size:16.5px;margin:0 0 4px;line-height:1.5}
.prob p{margin:0;font-size:14.5px;color:var(--muted);line-height:1.7}
.answer{margin-top:28px;border-radius:var(--r);background:linear-gradient(120deg,var(--teal),#0e9c8c);color:#fff;padding:26px 22px;display:flex;flex-direction:column;gap:10px}
@media(min-width:800px){.answer{flex-direction:row;align-items:center;gap:24px;padding:30px 34px}}
.answer strong{font-size:clamp(19px,3vw,24px);line-height:1.5}
.answer p{margin:0;color:rgba(255,255,255,.88);font-size:15px}

/* 向いている方 */
.fits{display:grid;gap:14px}
@media(min-width:700px){.fits{grid-template-columns:repeat(2,1fr)}}
@media(min-width:1000px){.fits{grid-template-columns:repeat(4,1fr)}}
.fit{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:22px 20px;box-shadow:var(--shadow)}
.fit .ib{width:48px;height:48px;border-radius:14px;background:var(--mintbg);color:var(--teal);display:grid;place-items:center;margin-bottom:12px}
.fit h3{font-size:17px;line-height:1.5;margin:0 0 6px}
.fit p{margin:0;font-size:14.5px;color:var(--muted);line-height:1.7}

/* 機能ナビ */
.fnav{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin:0 0 56px;padding:0;list-style:none}
@media(min-width:800px){.fnav{grid-template-columns:repeat(5,1fr)}}
.fnav a{display:flex;flex-direction:column;align-items:flex-start;gap:6px;text-decoration:none;background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px;font-weight:900;font-size:14.5px;line-height:1.45;height:100%}
.fnav a:hover{border-color:var(--teal)}
.fnav .n{font-size:11px;letter-spacing:.14em;color:var(--teal)}
.fnav .ic{color:var(--teal)}

/* 機能ブロック */
.feat{display:grid;gap:28px;align-items:center;padding:8px 0 64px}
.feat + .feat{border-top:1px dashed var(--line);padding-top:64px}
.feat:last-child{padding-bottom:0}
@media(min-width:900px){.feat{grid-template-columns:1fr 1fr;gap:56px}.feat.rev .fv{order:-1}}
.ft .num{display:inline-flex;align-items:center;gap:8px;font-size:12.5px;font-weight:900;letter-spacing:.14em;color:var(--teal);margin-bottom:8px}
.ft .num .ic{width:20px;height:20px}
.ft h3{font-size:clamp(22px,3.8vw,30px);line-height:1.45;margin:0 0 12px;font-weight:900}
.ft > p{margin:0 0 18px;color:var(--muted)}
.pts{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.pts li{display:flex;gap:10px;align-items:flex-start;font-size:15.5px;line-height:1.7}
.pts .ic{width:20px;height:20px;color:#fff;background:var(--teal);border-radius:50%;padding:3px;margin-top:3px}
.note{font-size:12.5px;color:var(--muted);margin-top:14px;line-height:1.7}
.fv{position:relative}
.panel{background:#fff;border:1px solid var(--line);border-radius:22px;box-shadow:var(--shadow);padding:18px;position:relative}
.panel .cap{position:absolute;top:-11px;left:16px;font-size:11px;font-weight:700;background:var(--navy3);color:#fff;border-radius:999px;padding:2px 10px}

/* チャット査定パネル */
.chatp .msgs{font-size:13.5px;padding:8px 2px 4px}
.chatp .m{max-width:86%}
.chatp .head{display:flex;align-items:center;gap:10px;border-bottom:1px solid var(--line);padding:4px 2px 12px;margin-bottom:6px;font-weight:900;font-size:14px}
.chatp .head .av{width:34px;height:34px;border-radius:50%;background:var(--mintbg);color:var(--teal);display:grid;place-items:center}
.chatp .head small{display:block;font-weight:500;color:var(--muted);font-size:11.5px}
.qr{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.qr span{font-size:12px;border:1px solid var(--teal);color:var(--teal);border-radius:999px;padding:3px 10px;background:#fff}

/* 撮影フローパネル */
.shoot{display:grid;gap:16px}
@media(min-width:520px){.shoot{grid-template-columns:168px 1fr;align-items:start}}
.cam{background:#0b1316;border-radius:24px;padding:10px;max-width:220px;margin:0 auto;width:100%}
.cam .vf{aspect-ratio:3/4;border-radius:16px;background:linear-gradient(180deg,#2a3c40,#1a2629);position:relative;display:grid;place-items:center;color:rgba(45,225,188,.95);overflow:hidden}
.cam .vf .car-guide{width:86%;filter:drop-shadow(0 0 6px rgba(45,225,188,.35))}
.cam .vf .tag{position:absolute;top:10px;left:10px;right:10px;display:flex;justify-content:space-between;font-size:11px;color:#fff;font-weight:700}
.cam .vf .tag b{background:rgba(45,225,188,.2);border:1px solid rgba(45,225,188,.6);border-radius:999px;padding:1px 8px}
.cam .vf .hint{position:absolute;bottom:10px;left:10px;right:10px;font-size:10.5px;color:rgba(255,255,255,.85);text-align:center;line-height:1.5}
.cam .ctl{display:flex;justify-content:center;padding:12px 0 4px}
.cam .shutter{width:46px;height:46px;border-radius:50%;background:#fff;box-shadow:0 0 0 4px rgba(255,255,255,.25)}
.steps9{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;counter-reset:s}
.steps9 li{counter-increment:s;font-size:12px;font-weight:700;line-height:1.35;border:1px solid var(--line);border-radius:10px;padding:8px 6px 7px;text-align:center;background:#fff;min-height:56px;display:flex;flex-direction:column;justify-content:center;gap:2px}
.steps9 li:before{content:counter(s);font-size:10.5px;color:var(--muted);font-weight:900}
.steps9 li.done{background:var(--mintbg);border-color:#a7e4db;color:var(--teal2)}
.steps9 li.now{background:var(--teal);border-color:var(--teal);color:#fff}
.steps9 li.now:before{color:rgba(255,255,255,.8)}

/* AI電話受付パネル */
.callp .row{display:flex;align-items:center;gap:12px;padding:12px 4px;border-bottom:1px solid var(--line)}
.callp .row:last-child{border-bottom:0}
.callp .st{flex:none;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:var(--mintbg);color:var(--teal)}
.callp .tt{font-weight:900;font-size:14.5px;line-height:1.5}
.callp .ss{font-size:12.5px;color:var(--muted);line-height:1.55}
.summary{margin-top:10px;background:var(--bg);border:1px solid var(--line);border-radius:14px;padding:12px 14px;font-size:13px;line-height:1.75}
.summary b{display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--teal);margin-bottom:4px}
.summary b .ic{width:16px;height:16px}
.summary dl{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;margin:0}
.summary dt{color:var(--muted)}
.summary dd{margin:0;font-weight:700}

/* LINE教育パネル */
.linep{background:#e9eef2;border-radius:22px;padding:14px;border:1px solid var(--line);box-shadow:var(--shadow);position:relative}
.linep .cap{position:absolute;top:-11px;left:16px;font-size:11px;font-weight:700;background:var(--navy3);color:#fff;border-radius:999px;padding:2px 10px}
.linep .lh{display:flex;align-items:center;gap:8px;font-weight:900;font-size:14px;padding:4px 4px 12px}
.linep .lh .av{width:32px;height:32px;border-radius:50%;background:var(--teal);color:#fff;display:grid;place-items:center}
.linep .lh .av .ic{width:16px;height:16px}
.card{background:#fff;border-radius:16px;overflow:hidden;margin-bottom:10px;box-shadow:0 1px 2px rgba(0,0,0,.06)}
.card .vid{aspect-ratio:16/6;background:linear-gradient(135deg,var(--navy3),var(--teal));display:grid;place-items:center;color:#fff}
.card .vid i{width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.18);display:grid;place-items:center}
.card .vid i:after{content:"";border-left:12px solid #fff;border-top:8px solid transparent;border-bottom:8px solid transparent;margin-left:3px}
.card .cb{padding:10px 12px;font-size:13px;line-height:1.6}
.card .cb b{display:block;font-size:13.5px}
.card .cb small{color:var(--muted)}
.quiz{display:grid;gap:6px;margin-top:8px}
.quiz span{border:1px solid var(--line);border-radius:10px;padding:6px 10px;font-size:12.5px}
.quiz span.ok{border-color:var(--teal);background:var(--mintbg);font-weight:700}

/* 管理パネル */
.tabs{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;margin-bottom:12px;scrollbar-width:none}
.tabs::-webkit-scrollbar{display:none}
.tabs button{flex:none;font-family:inherit;font-size:13px;font-weight:900;border:1px solid var(--line);background:#fff;color:var(--muted);border-radius:999px;padding:7px 14px;cursor:pointer}
.tabs button[aria-selected="true"]{background:var(--teal);border-color:var(--teal);color:#fff}
.tabpanel{display:none}
.tabpanel.on{display:block}
.feat > *,.shoot > *,.ctabox > *{min-width:0}
.kanban{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
@media(min-width:520px){.kanban{grid-template-columns:repeat(4,1fr)}}
.col{background:var(--bg);border-radius:12px;padding:8px;min-width:0}
.col h4{margin:0 0 8px;font-size:12px;color:var(--muted)}
.tk{background:#fff;border:1px solid var(--line);border-radius:10px;padding:8px;margin-bottom:6px}
.tk i{display:block;height:7px;border-radius:4px;background:#d7e3e1;margin-bottom:5px}
.tk i:nth-child(2){width:70%}
.tk i:last-child{margin-bottom:0;width:45%;background:#a7e4db}
.list{display:grid;gap:8px}
.li{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:13.5px}
.li .ic{color:var(--teal);width:20px;height:20px}
.li .pill{margin-left:auto;font-size:11.5px;font-weight:700;border-radius:999px;padding:2px 10px;background:var(--mintbg);color:var(--teal2);white-space:nowrap}
.li .pill.w{background:var(--goldbg);color:#7a5a00}
.li .grow{flex:1;min-width:0}
.li .grow i{display:block;height:7px;border-radius:4px;background:#d7e3e1;width:80%}
.li .grow i + i{margin-top:5px;width:50%}
.stars{color:var(--gold);display:flex;gap:1px}
.stars .ic{width:14px;height:14px;fill:currentColor}

/* 本部サポート */
.sup{display:grid;gap:16px}
@media(min-width:860px){.sup{grid-template-columns:repeat(3,1fr)}}
.supc{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:var(--r);padding:26px 22px}
.supc .ib{width:52px;height:52px;border-radius:14px;background:rgba(45,225,188,.14);color:var(--mint);display:grid;place-items:center;margin-bottom:14px}
.supc h3{margin:0 0 8px;font-size:19px}
.supc p{margin:0;color:rgba(255,255,255,.8);font-size:15px}
.dark .note{color:rgba(255,255,255,.62)}

/* 開業までの流れ */
.flow{list-style:none;margin:0;padding:0;display:grid;gap:0;counter-reset:f;max-width:820px;margin:0 auto}
.flow li{counter-increment:f;position:relative;padding:0 0 26px 64px}
.flow li:last-child{padding-bottom:0}
.flow li:before{content:counter(f);position:absolute;left:0;top:0;width:44px;height:44px;border-radius:50%;background:var(--teal);color:#fff;font-weight:900;display:grid;place-items:center;font-size:17px;box-shadow:0 0 0 6px var(--mintbg)}
.flow li:after{content:"";position:absolute;left:21px;top:50px;bottom:4px;width:2px;background:linear-gradient(var(--teal),#a7e4db)}
.flow li:last-child:after{display:none}
.flow h3{margin:6px 0 4px;font-size:18px;line-height:1.5}
.flow p{margin:0;color:var(--muted);font-size:15px}
.flow li:last-child:before{background:var(--gold);color:var(--goldink);box-shadow:0 0 0 6px var(--goldbg)}

/* 料金 */
.prices{display:grid;gap:14px}
@media(min-width:860px){.prices{grid-template-columns:repeat(3,1fr)}}
.pc{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:24px 22px;box-shadow:var(--shadow);display:flex;flex-direction:column}
.pc .lb{font-weight:900;font-size:16px;display:flex;align-items:center;gap:8px}
.pc .lb:before{content:"";width:8px;height:8px;border-radius:2px;background:var(--teal)}
.pc .pv{margin:12px 0 10px;display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 6px}
.pc .pv .p{font-size:clamp(34px,8vw,44px);font-weight:900;letter-spacing:.01em;line-height:1.1;font-feature-settings:"tnum"}
.pc .pv .u{font-size:18px;font-weight:900}
.pc .pv .t{font-size:13px;font-weight:900;color:var(--teal2);background:var(--mintbg);border-radius:6px;padding:2px 8px;margin-left:2px}
.pc .nt{margin:auto 0 0;font-size:14px;color:var(--muted);border-top:1px solid var(--line);padding-top:12px;line-height:1.7}
.pextra{margin-top:14px;background:#fff;border:1.5px dashed #b9cfcb;border-radius:var(--r);padding:20px 22px;display:grid;gap:8px}
@media(min-width:760px){.pextra{grid-template-columns:auto 1fr;align-items:center;gap:24px}}
.pextra .lb{font-weight:900;font-size:16px}
.pextra .tx{font-size:15px}
.pextra .tx b{display:inline-block;background:var(--goldbg);color:#5b4300;border-radius:6px;padding:1px 8px;margin-right:6px;font-size:13.5px}
.ptable{width:100%;border-collapse:collapse;margin-top:26px;font-size:15px;background:#fff;border-radius:14px;overflow:hidden;border:1px solid var(--line)}
.ptable th,.ptable td{text-align:left;padding:13px 16px;border-bottom:1px solid var(--line);vertical-align:top}
.ptable tr:last-child th,.ptable tr:last-child td{border-bottom:0}
.ptable th{width:30%;background:var(--bg);font-weight:900;white-space:nowrap}
.ptable td b{font-size:16px}
@media(max-width:600px){.ptable,.ptable tbody,.ptable tr,.ptable th,.ptable td{display:block;width:100%}.ptable th{border-bottom:0;padding-bottom:4px;white-space:normal}.ptable td{padding-top:4px}}
.pnotes{margin:16px 0 0;padding-left:1.2em;color:var(--muted);font-size:13px;line-height:1.8}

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
.ctabox{display:grid;gap:28px}
@media(min-width:960px){.ctabox{grid-template-columns:.9fr 1.1fr;gap:48px;align-items:start}}
.ctabox .sh{margin-bottom:20px}
.cbul{list-style:none;margin:0 0 20px;padding:0;display:grid;gap:10px}
.cbul li{display:flex;gap:10px;font-size:15.5px;color:rgba(255,255,255,.9)}
.cbul .ic{color:var(--mint);margin-top:3px;width:20px;height:20px}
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
.fld label .rq{font-size:11px;background:#b42318;color:#fff;border-radius:4px;padding:1px 6px;margin-left:6px;vertical-align:1px}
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
@media(prefers-reduced-motion:reduce){.rv{opacity:1;transform:none;transition:none}html{scroll-behavior:auto}.typing i{animation:none}}
`;

const problems = PROBLEMS.map(
  (p) => `<div class="prob rv"><div class="badge">${ic(p.icon)}</div><div><h3>${p.t}</h3><p>${p.b}</p></div></div>`,
).join('');

const fits = FITS.map(
  (f) => `<div class="fit rv"><div class="ib">${ic(f.icon)}</div><h3>${f.t}</h3><p>${f.b}</p></div>`,
).join('');

const photoSteps = PHOTO_STEPS.map((s, i) => `<li class="${i < 2 ? 'done' : i === 2 ? 'now' : ''}">${s}</li>`).join('');

const flow = FLOW.map((f) => `<li class="rv"><h3>${f.t}</h3><p>${f.b}</p></li>`).join('');

const faq = FAQ.map(
  (f, i) => `<details${i === 0 ? ' open' : ''}><summary>${f.q}</summary><div class="a"><div>${f.a}</div></div></details>`,
).join('');

const support = SUPPORT.map(
  (s) => `<div class="supc rv"><div class="ib">${ic(s.icon)}</div><h3>${s.t}</h3><p>${s.b}</p></div>`,
).join('');

const prices = PRICES.map(
  (p) =>
    `<div class="pc rv"><div class="lb">${p.label}</div><div class="pv"><span class="p">${p.price}</span><span class="u">${p.unit}</span><span class="t">${p.tax}</span></div><p class="nt">${p.note}</p></div>`,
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
    form.reset();
    var k=document.querySelector('input[name="kind"]:checked');
    setKind(k?k.value:'doc');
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
      <a href="#features">特長</a><a href="#support">本部サポート</a><a href="#flow">開業までの流れ</a><a href="#price">料金</a><a href="#faq">よくある質問</a>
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
    <div>
      <span class="eyebrow">バイモFC｜車買取フランチャイズ 加盟店募集</span>
      <h1 id="hero-h">車買取の開業を、<br><em>仕組みごと</em>はじめる。</h1>
      <p class="lead">チャット査定、写真撮影フロー、AI電話受付、案件から会計までの管理、加盟専用LINEでの教育。車買取に必要な受付・査定・管理の仕組みと本部サポートをそろえて、加盟店さまの開業と運営を支えます。</p>
      <ul class="chips">
        <li>${ic('chat')}チャット査定</li>
        <li>${ic('camera')}写真撮影フロー</li>
        <li>${ic('phone')}AI電話受付</li>
        <li>${ic('bubble')}加盟専用LINE教育</li>
        <li>${ic('board')}案件・契約・口コミ・会計管理</li>
      </ul>
      <div class="cta-row">
        <a class="btn btn-gold btn-lg" href="#apply" data-kind="doc">${ic('file')}資料を請求する</a>
        <a class="btn btn-line btn-lg" href="#apply" data-kind="consult">${ic('users')}個別相談をする</a>
      </div>
      <p class="fine">※料金は加盟金・保証金・月額を本ページに掲示しています。出品料・成約手数料は資料請求・ご相談時にご案内します。</p>
    </div>

    <div class="stage" aria-hidden="true">
      <span class="mock-label">画面イメージ</span>
      <div class="phone">
        <div class="screen">
          <div class="bar"><span class="dot">${ic('chat')}</span>チャット査定</div>
          <div class="msgs">
            <div class="m s">お車の査定ですね。車種・年式・走行距離を教えてください。</div>
            <div class="m c">軽自動車です。年式と走行距離はこちらに書きました。</div>
            <div class="m s">ありがとうございます。撮影ガイドに沿って写真をお送りください。</div>
            <div class="m ph"><span></span><span></span><span></span></div>
            <div class="m s typing"><i></i><i></i><i></i></div>
          </div>
        </div>
      </div>
      <div class="float f1">${ic('phone')}<div><b>AI電話受付</b><small>不在時の着信を受付・要約して通知</small></div></div>
      <div class="float f2">${ic('camera')}<div><b>撮影ガイド 3/9</b><small>左側面：車全体を枠に合わせて</small></div></div>
    </div>
  </div>
</section>

<section class="sec alt" id="issues" aria-labelledby="issues-h">
  <div class="wrap">
    <div class="sh">
      <span class="kicker">ISSUES</span>
      <h2 id="issues-h">車買取の現場で、<br>こんなお悩みは<wbr>ありませんか？</h2>
      <p>受付・査定・管理のどこかが属人的だと、取りこぼしやムダが生まれます。</p>
    </div>
    <div class="probs">${problems}</div>
    <div class="answer rv">
      <strong>バイモFCは、受付から管理までを<br>ひとつの仕組みにそろえます。</strong>
      <p>お客さまとの最初の接点（チャット・電話）、査定に必要な写真、契約・口コミ・会計の管理、スタッフの教育までを、加盟店で同じ型で運用できるようにします。</p>
    </div>
  </div>
</section>

<section class="sec" id="fit" aria-labelledby="fit-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">FOR YOU</span>
      <h2 id="fit-h">こんな事業者さま・開業希望の方に</h2>
      <p>既存の事業に車買取を加えたい方から、これから開業したい方まで。</p>
    </div>
    <div class="fits">${fits}</div>
  </div>
</section>

<section class="sec alt" id="features" aria-labelledby="features-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">FEATURES</span>
      <h2 id="features-h">加盟店で使える5つの仕組み</h2>
      <p>受付・査定・教育・管理を、加盟店ごとにバラバラにしないための仕組みです。</p>
    </div>
    <ul class="fnav">
      <li><a href="#f-chat"><span class="n">01</span>${ic('chat')}チャット査定</a></li>
      <li><a href="#f-photo"><span class="n">02</span>${ic('camera')}写真撮影フロー</a></li>
      <li><a href="#f-call"><span class="n">03</span>${ic('phone')}AI電話受付</a></li>
      <li><a href="#f-line"><span class="n">04</span>${ic('bubble')}加盟専用LINE教育</a></li>
      <li><a href="#f-manage"><span class="n">05</span>${ic('board')}案件・契約・口コミ・会計管理</a></li>
    </ul>

    <div class="feat" id="f-chat">
      <div class="ft rv">
        <span class="num">${ic('chat')}FEATURE 01</span>
        <h3>チャット査定</h3>
        <p>電話や来店の前に、お客さまがチャットで気軽に査定を相談できます。必要な情報を順番に聞き取るので、やり取りの抜け漏れを減らせます。</p>
        <ul class="pts">
          <li>${ic('check')}車種・年式・走行距離・状態などを順番に聞き取り</li>
          <li>${ic('check')}写真の送付まで、同じ画面で案内</li>
          <li>${ic('check')}やり取りの履歴は案件管理にそのままつながる</li>
        </ul>
      </div>
      <div class="fv rv">
        <div class="panel chatp">
          <span class="cap">画面イメージ</span>
          <div class="head"><span class="av">${ic('chat')}</span><div>チャット査定<small>加盟店：〇〇店</small></div></div>
          <div class="msgs">
            <div class="m s">査定のご相談ありがとうございます。まずはお車の情報を教えてください。</div>
            <div class="qr"><span>車種を入力</span><span>年式を選ぶ</span><span>走行距離を選ぶ</span></div>
            <div class="m c">入力しました。キズが少しあります。</div>
            <div class="m s">承知しました。次に、撮影ガイドに沿って写真をお送りください。</div>
            <div class="m ph"><span></span><span></span><span></span></div>
            <div class="m s">写真を確認しました。担当者から査定のご連絡をします。</div>
          </div>
        </div>
      </div>
    </div>

    <div class="feat rev" id="f-photo">
      <div class="ft rv">
        <span class="num">${ic('camera')}FEATURE 02</span>
        <h3>写真撮影フロー</h3>
        <p>査定に必要な写真を、1画面1カットのガイドで順番に撮影。撮る人によって写真がばらつかないよう、カットごとに撮り方を表示します。</p>
        <ul class="pts">
          <li>${ic('check')}フロント・リア・側面・室内・メーターなどを順番に案内</li>
          <li>${ic('check')}枠線のガイドで、車全体の写り方をそろえる</li>
          <li>${ic('check')}撮り直し・あとで撮るにも対応し、最後に一覧で確認</li>
        </ul>
      </div>
      <div class="fv rv">
        <div class="panel">
          <span class="cap">画面イメージ</span>
          <div class="shoot">
            <div class="cam">
              <div class="vf">
                <div class="tag"><b>3 / 9</b><span>左側面</span></div>
                ${CAR_SIDE}
                <div class="hint">車全体が枠に収まるように、真横から撮影してください</div>
              </div>
              <div class="ctl"><span class="shutter"></span></div>
            </div>
            <ol class="steps9" aria-label="撮影カットの順番">${photoSteps}</ol>
          </div>
        </div>
      </div>
    </div>

    <div class="feat" id="f-call">
      <div class="ft rv">
        <span class="num">${ic('phone')}FEATURE 03</span>
        <h3>AI電話受付</h3>
        <p>作業中や営業時間外など、すぐに電話に出られないときはAIが一次受付。用件をうかがい、要点をまとめて加盟店へ通知します。折り返しの判断がしやすくなります。</p>
        <ul class="pts">
          <li>${ic('check')}用件・お車の情報・連絡先などを聞き取り</li>
          <li>${ic('check')}受付内容を要約して通知、折り返しの漏れを防ぐ</li>
          <li>${ic('check')}受付の記録は案件として管理画面に残る</li>
        </ul>
        <p class="note">※受付の時間帯・聞き取り項目などの設定は、資料・個別説明でご案内します。</p>
      </div>
      <div class="fv rv">
        <div class="panel callp">
          <span class="cap">画面イメージ</span>
          <div class="row"><span class="st">${ic('phone')}</span><div><div class="tt">着信をAIが受付</div><div class="ss">スタッフが対応できないときの着信</div></div></div>
          <div class="row"><span class="st">${ic('clip')}</span><div><div class="tt">用件をうかがう</div><div class="ss">買取の相談か、どんなお車か、連絡先 など</div></div></div>
          <div class="row"><span class="st">${ic('mail')}</span><div><div class="tt">要約を加盟店へ通知</div><div class="ss">内容を確認して、担当者が折り返し</div></div></div>
          <div class="summary">
            <b>${ic('file')}受付メモ（例）</b>
            <dl>
              <dt>用件</dt><dd>車の買取の相談</dd>
              <dt>お車</dt><dd>普通車・自家用</dd>
              <dt>希望</dt><dd>平日夕方に折り返し希望</dd>
            </dl>
          </div>
        </div>
      </div>
    </div>

    <div class="feat rev" id="f-line">
      <div class="ft rv">
        <span class="num">${ic('bubble')}FEATURE 04</span>
        <h3>加盟専用LINE教育</h3>
        <p>加盟店さま専用のLINEで、研修動画や確認テスト、本部からのお知らせを受け取れます。スマホでいつでも学び直せるので、新しいスタッフの教育にも使えます。</p>
        <ul class="pts">
          <li>${ic('check')}査定・受付・契約・手続きの流れを動画で学ぶ</li>
          <li>${ic('check')}確認テストで理解度をチェック</li>
          <li>${ic('check')}本部からのお知らせ・最新情報もLINEで受け取り</li>
        </ul>
      </div>
      <div class="fv rv">
        <div class="linep">
          <span class="cap">画面イメージ</span>
          <div class="lh"><span class="av">${ic('learn')}</span>バイモFC 加盟店専用</div>
          <div class="card"><div class="vid"><i></i></div><div class="cb"><b>研修動画：査定前の確認ポイント</b><small>研修コンテンツ</small></div></div>
          <div class="card"><div class="cb"><b>確認テスト</b>写真撮影で最初に撮るカットは？<div class="quiz"><span class="ok">フロント（正面）</span><span>メーター</span><span>エンジンルーム</span></div></div></div>
        </div>
      </div>
    </div>

    <div class="feat" id="f-manage">
      <div class="ft rv">
        <span class="num">${ic('board')}FEATURE 05</span>
        <h3>案件・契約・口コミ・会計管理</h3>
        <p>問い合わせから査定、契約、引き取り、入金までの案件の進み具合と、口コミ・会計の情報をひとつの管理画面で確認できます。</p>
        <ul class="pts">
          <li>${ic('check')}案件：受付から完了までを段階ごとに管理</li>
          <li>${ic('check')}契約：書類の準備・締結状況を確認</li>
          <li>${ic('check')}口コミ：お客さまの声の依頼・確認</li>
          <li>${ic('check')}会計：入出金の記録と確認</li>
        </ul>
      </div>
      <div class="fv rv">
        <div class="panel">
          <span class="cap">画面イメージ</span>
          <div class="tabs" role="tablist" aria-label="管理画面のタブ">
            <button type="button" role="tab" aria-selected="true" aria-controls="tp-case" id="tb-case">案件</button>
            <button type="button" role="tab" aria-selected="false" aria-controls="tp-contract" id="tb-contract">契約</button>
            <button type="button" role="tab" aria-selected="false" aria-controls="tp-review" id="tb-review">口コミ</button>
            <button type="button" role="tab" aria-selected="false" aria-controls="tp-acc" id="tb-acc">会計</button>
          </div>
          <div class="tabpanel on" id="tp-case" role="tabpanel" aria-labelledby="tb-case">
            <div class="kanban">
              <div class="col"><h4>受付</h4><div class="tk"><i></i><i></i><i></i></div><div class="tk"><i></i><i></i><i></i></div></div>
              <div class="col"><h4>査定中</h4><div class="tk"><i></i><i></i><i></i></div></div>
              <div class="col"><h4>契約</h4><div class="tk"><i></i><i></i><i></i></div></div>
              <div class="col"><h4>完了</h4><div class="tk"><i></i><i></i><i></i></div></div>
            </div>
          </div>
          <div class="tabpanel" id="tp-contract" role="tabpanel" aria-labelledby="tb-contract">
            <div class="list">
              <div class="li">${ic('file')}<div class="grow"><i></i><i></i></div><span class="pill">締結済み</span></div>
              <div class="li">${ic('file')}<div class="grow"><i></i><i></i></div><span class="pill w">書類待ち</span></div>
              <div class="li">${ic('file')}<div class="grow"><i></i><i></i></div><span class="pill w">確認中</span></div>
            </div>
          </div>
          <div class="tabpanel" id="tp-review" role="tabpanel" aria-labelledby="tb-review">
            <div class="list">
              <div class="li">${ic('star')}<div class="grow"><i></i><i></i></div><span class="pill w">依頼済み</span></div>
              <div class="li">${ic('star')}<div class="grow"><i></i><i></i></div><span class="pill">確認済み</span></div>
              <div class="li">${ic('star')}<div class="grow"><i></i><i></i></div><span class="pill w">返信待ち</span></div>
            </div>
          </div>
          <div class="tabpanel" id="tp-acc" role="tabpanel" aria-labelledby="tb-acc">
            <div class="list">
              <div class="li">${ic('calc')}<div class="grow"><i></i><i></i></div><span class="pill">入金確認</span></div>
              <div class="li">${ic('calc')}<div class="grow"><i></i><i></i></div><span class="pill w">支払予定</span></div>
              <div class="li">${ic('calc')}<div class="grow"><i></i><i></i></div><span class="pill">記録済み</span></div>
            </div>
          </div>
          <p class="note">※画面は開発中のイメージです。表示項目・名称は変更になる場合があります。</p>
        </div>
      </div>
    </div>
  </div>
</section>

<section class="sec dark" id="support" aria-labelledby="support-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">SUPPORT</span>
      <h2 id="support-h">本部サポート</h2>
      <p>仕組みを渡して終わりではなく、案件・教育・集客の面から加盟店さまを支えます。</p>
    </div>
    <div class="sup">${support}</div>
    <p class="note" style="text-align:center;margin-top:22px">※買取案件の配分は、件数・時期・収益をお約束するものではありません。配分・優先表示の条件は資料でご案内します。</p>
  </div>
</section>

<section class="sec" id="flow" aria-labelledby="flow-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">FLOW</span>
      <h2 id="flow-h">開業までの流れ</h2>
      <p>資料請求・ご相談から開業まで、本部が順番にご案内します。</p>
    </div>
    <ol class="flow">${flow}</ol>
  </div>
</section>

<section class="sec alt" id="price" aria-labelledby="price-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">PRICE</span>
      <h2 id="price-h">料金</h2>
      <p>加盟金・保証金・月額は以下のとおりです。</p>
    </div>
    <div class="prices">${prices}</div>
    <div class="pextra rv">
      <div class="lb">出品料・成約手数料</div>
      <div class="tx"><b>別途</b>詳細は資料請求・相談時にご案内します。</div>
    </div>
    <table class="ptable rv" aria-label="料金一覧">
      <tbody>
        <tr><th scope="row">加盟金</th><td><b>550,000円（税別）</b></td></tr>
        <tr><th scope="row">保証金</th><td><b>100,000円（税込）</b></td></tr>
        <tr><th scope="row">月額</th><td><b>55,000円（税別）</b><br>システム料22,000円を含む</td></tr>
        <tr><th scope="row">出品料・成約手数料</th><td>別途（詳細は資料請求・相談時にご案内）</td></tr>
      </tbody>
    </table>
    <ul class="pnotes">
      <li>保証金の取り扱いは、資料・契約内容でご確認ください。</li>
      <li>本ページは確認用モックです。正式な条件は契約書・資料の記載が優先します。</li>
    </ul>
  </div>
</section>

<section class="sec" id="faq" aria-labelledby="faq-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">FAQ</span>
      <h2 id="faq-h">よくある質問</h2>
    </div>
    <div class="faq">${faq}</div>
  </div>
</section>

<section class="sec dark" id="apply" aria-labelledby="apply-h">
  <div class="wrap ctabox">
    <div>
      <div class="sh">
        <span class="kicker">CONTACT</span>
        <h2 id="apply-h">資料請求・個別相談</h2>
        <p>バイモFCの仕組み・料金・開業までの流れをまとめた資料をお送りします。個別相談では、事業内容やご希望エリアをうかがったうえでご説明します。</p>
      </div>
      <ul class="cbul">
        <li>${ic('check')}出品料・成約手数料は、資料請求・ご相談時にご案内します</li>
        <li>${ic('check')}既存事業との組み合わせ方もご相談いただけます</li>
        <li>${ic('check')}加盟には審査があります</li>
      </ul>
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
        <div class="fld"><label for="f-company">会社名・屋号</label><input id="f-company" type="text" placeholder="例）〇〇自動車" autocomplete="off"></div>
        <div class="fld"><label for="f-tel">電話番号<span class="rq">必須</span></label><input id="f-tel" type="tel" inputmode="tel" placeholder="例）090-0000-0000" autocomplete="off"></div>
        <div class="fld"><label for="f-mail">メールアドレス<span class="rq">必須</span></label><input id="f-mail" type="email" inputmode="email" placeholder="例）name@example.com" autocomplete="off"></div>
        <div class="fld"><label for="f-area">開業希望エリア</label><input id="f-area" type="text" placeholder="例）福島県いわき市" autocomplete="off"></div>
        <div class="fld"><label for="f-type">現在のご状況</label>
          <select id="f-type"><option>選択してください</option><option>中古車販売・買取の事業者</option><option>整備・板金など自動車関連の事業者</option><option>その他の事業者</option><option>これから開業を検討している</option></select>
        </div>
      </div>
      <div class="fg" style="margin-top:14px">
        <div class="fld"><label for="f-msg">ご質問・ご相談内容</label><textarea id="f-msg" placeholder="気になる点があればご記入ください" autocomplete="off"></textarea></div>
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
