// バイモ 車の売却・査定相談 広告LP（確認用モック）
// - バイモFCの集客の方法2「外部の広告案件」の受け皿となるページ。車を売りたい方・査定を相談したい方向け。
//   広告を見た方からの問い合わせを、加盟店（加盟者）への相談・査定につなげる。
// - 構成：FV → 売却の不安への共感 → BUYMOの仕組み → 流れ → ご用意いただく情報 → よくある質問 → 問い合わせフォーム
// - 書かないこと：「無料」「高額買取」「必ず高く売れる」などの保証・誇大表現、No.1、業界初、実績、
//   根拠のない価格例・相場、広告の媒体名・運営者名の創作。
// - 査定額は車両の状態や相場によって変わること、最終確認は人が行うことを明記する。
// - フォームは送信しない（入力内容はどこにも送られず、保存もしない）。noindex。本番では 404（route.ts）。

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

// ── FV ───────────────────────────────────────────────────────────
const TARGETS = ['車を手放すか迷っている方', '今の車の査定額を知りたい方', '売却の進め方を相談したい方'];
const FV_POINTS = [
  { icon: 'camera', t: '写真と車の情報から相談' },
  { icon: 'search', t: '相場を確認し、根拠を説明' },
  { icon: 'file', t: '契約はシステムと電子契約で' },
];

// ── 共感：売却の不安 ──────────────────────────────────────────────
const WORRIES = [
  { icon: 'help', t: '査定額が、どう決まるのか<span class="ib">分からない</span>', a: '相場を確認し、根拠を示しながらご説明します。' },
  { icon: 'search', t: '今の相場が、<span class="ib">見当もつかない</span>', a: '専用のシステムで相場を検索し、確認したうえでお伝えします。' },
  { icon: 'user', t: '相談したら、売らないと<span class="ib">いけない気がする</span>', a: '査定と説明を聞いたうえで、ご納得いただけた場合に契約へ進みます。' },
  { icon: 'clock', t: '忙しくて、<span class="ib">時間がとれない</span>', a: '写真と車の情報を送るところから、相談を始められます。' },
  { icon: 'file', t: '契約や書類の手続きが、<span class="ib">難しそう</span>', a: 'システムと電子契約で進め、手続きの手間を減らします。' },
  { icon: 'wallet', t: '引き渡しや入金の流れが<span class="ib">心配</span>', a: '契約のときに、引き渡しと入金の進め方をご説明します。' },
];

// ── BUYMOの仕組み ─────────────────────────────────────────────────
const SYSTEM = [
  { icon: 'camera', t: '写真と車の情報を送る', b: '車種・年式・走行距離・車両の状態と、車の写真を送っていただきます。担当の加盟店が、内容を確認してご連絡します。' },
  { icon: 'search', t: '専用のシステムで<span class="ib">相場を検索し、</span><span class="ib">根拠を確認</span>', b: 'いただいた情報をもとに、専用のシステムで相場を検索します。査定額の根拠を確認したうえで、査定を進めます。' },
  { icon: 'users', t: '本部と一緒に値決め', b: '担当の加盟店が一人で決めるのではなく、本部と確認しながら査定額を決めます。' },
  { icon: 'file', t: '契約は、電子契約とAIで<span class="ib">手間を減らす</span>', b: '契約はシステムと電子契約で進め、入力などの手間をAIで減らします。契約内容の最終確認は人が行います。' },
];

// ── 流れ ───────────────────────────────────────────────────────────
const FLOW = [
  { t: '問い合わせ', b: 'このページのフォームから、車の情報とご希望を送っていただきます。' },
  { t: '聞き取り・写真確認', b: '担当の加盟店からご連絡し、車の状態をうかがって、写真を確認します。' },
  { t: '査定・説明', b: '相場と車の状態をもとに査定し、査定額と根拠をご説明します。' },
  { t: '契約', b: 'ご納得いただけた場合に、システムと電子契約で契約を進めます。' },
  { t: '車両引き渡し・入金', b: '契約内容にそって、車両の引き渡しと入金の手続きを進めます。' },
];

// ── ご用意いただく情報 ───────────────────────────────────────────
const NEEDS = [
  { icon: 'car', t: '車種', b: 'メーカー名と車名' },
  { icon: 'clock', t: '年式', b: '初度登録の年' },
  { icon: 'map', t: '走行距離', b: 'メーターに表示されている距離' },
  { icon: 'help', t: '車両の状態', b: 'キズ・へこみ・修理歴・気になるところ' },
  { icon: 'camera', t: '写真', b: '外観の前後左右・内装・メーターなど' },
];

// ── よくある質問 ───────────────────────────────────────────────────
const FAQ = [
  { q: '相談したら、売らないといけませんか？', a: 'いいえ。査定額と根拠の説明を聞いたうえで、ご納得いただけた場合に契約へ進みます。' },
  { q: '査定額は、どのように決まりますか？', a: '車の情報と写真をもとに専用のシステムで相場を検索し、根拠を確認したうえで、担当の加盟店が本部と一緒に値決めします。査定額は車両の状態や相場によって変わります。' },
  { q: '問い合わせの前に、査定額の目安を教えてもらえますか？', a: 'このページでは、価格の例や相場はお示ししていません。査定額は車両の状態や相場によって変わるため、車の情報と写真を確認したうえでご説明します。' },
  { q: '写真がなくても相談できますか？', a: '相談はできます。査定の前に、車の写真を確認させていただきます。' },
  { q: '契約は、どのように進みますか？', a: 'システムと電子契約で進め、入力などの手間をAIで減らします。契約内容の最終確認は人が行います。' },
  { q: '対応しているエリアは？', a: 'お住まいのエリアをうかがい、対応できるかを確認してご案内します。' },
  { q: '入金の時期や方法は？', a: '契約のときに、入金の時期と方法をご説明します。' },
];

const css = `
:root{
  --blue:#00225d;--blue2:#0b3a8c;--blue3:#1450b8;--bluebg:#eef3fc;--blueline:#bcd0f5;
  --yellow:#ffc629;--yellow2:#f2b705;--ybg:#fff6d6;--yline:#f5d56b;
  --ink:#0f1b33;--muted:#55617a;--line:#e2e8f2;--bg:#f6f8fc;
  --shadow:0 10px 30px rgba(0,34,93,.08);
}
*{box-sizing:border-box}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;font-family:"Noto Sans JP","Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic",Meiryo,sans-serif;color:var(--ink);background:#fff;line-height:1.8;font-size:16px;overflow-x:hidden;padding-bottom:76px}
@media(min-width:900px){body{padding-bottom:0}}
img{max-width:100%}
a{color:var(--blue3)}
h1,h2,h3{margin:0;line-height:1.4}
.ib{display:inline-block}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.ic{width:20px;height:20px;flex:none}
.wrap{max-width:1120px;margin:0 auto;padding:0 20px}

.mockbar{background:var(--ybg);border-bottom:1px solid var(--yline);color:#5a4200;font-size:13px;line-height:1.6;text-align:center;padding:8px 16px}
.mockbar a{color:#5a4200;font-weight:700}

.hd{position:sticky;top:0;z-index:20;background:rgba(255,255,255,.96);border-bottom:1px solid var(--line);backdrop-filter:blur(8px)}
.hd .wrap{display:flex;align-items:center;gap:12px;height:62px}
.brand{display:flex;align-items:center;gap:8px;text-decoration:none;color:var(--blue);font-weight:900;font-size:14px}
.brand img{display:block;height:28px;width:auto}
.hd .btn{margin-left:auto}

.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border-radius:999px;font-weight:900;text-decoration:none;border:2px solid transparent;cursor:pointer;font-family:inherit;line-height:1.3;transition:transform .15s,box-shadow .15s}
.btn:hover{transform:translateY(-1px)}
.btn .ic{width:20px;height:20px}
.btn-y{background:var(--yellow);color:var(--blue);box-shadow:0 8px 20px rgba(242,183,5,.35)}
.btn-b{background:var(--blue);color:#fff}
.btn-o{background:#fff;color:var(--blue);border-color:var(--blue)}
.btn-sm{padding:8px 16px;font-size:14px}
.btn-lg{padding:16px 28px;font-size:17px}
.cta-row{display:grid;gap:10px;margin-top:6px}
@media(min-width:600px){.cta-row{display:flex;flex-wrap:wrap}}
.cta-note{font-size:13px;color:var(--muted);margin:10px 0 0}

.hero{position:relative;overflow:hidden;background:linear-gradient(160deg,#f3f7ff 0%,#fff 55%,#fffaf0 100%)}
.hero:before{content:"";position:absolute;right:-130px;top:-150px;width:240px;height:240px;border-radius:50%;background:var(--yellow);opacity:.9;z-index:0}
@media(min-width:960px){.hero:before{right:-120px;top:-160px;width:420px;height:420px}}
.hero .wrap{position:relative;z-index:1;display:grid;gap:24px;padding-top:28px;padding-bottom:52px}
@media(min-width:960px){.hero h1{font-size:clamp(34px,3.4vw,44px)}.hero .wrap{grid-template-columns:1.05fr .95fr;gap:44px;align-items:center;padding-top:60px;padding-bottom:76px}}
.eyebrow{display:inline-flex;align-items:center;gap:10px;font-size:14px;font-weight:900;color:var(--blue3);letter-spacing:.06em;margin-bottom:12px}
.eyebrow:before{content:"";width:28px;height:2px;background:var(--blue3)}
.targets{list-style:none;margin:0 0 16px;padding:0;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.targets .lb{font-size:13px;font-weight:900;color:var(--muted)}
.targets .t{font-size:13.5px;font-weight:700;background:var(--ybg);border:1px solid var(--yline);border-radius:999px;padding:3px 12px}
.hero h1{font-size:clamp(30px,6.4vw,50px);font-weight:900;color:var(--blue);letter-spacing:.01em;margin-bottom:14px}
.hero h1 em{white-space:nowrap;font-style:normal;background:linear-gradient(transparent 62%,var(--yellow) 62%)}
.lead{font-size:clamp(15px,2vw,17px);color:var(--muted);margin:0 0 18px}
.fvp{list-style:none;margin:0 0 20px;padding:0;display:grid;gap:8px}
@media(min-width:560px){.fvp{grid-template-columns:repeat(3,1fr)}}
.fvp li{display:flex;align-items:center;gap:8px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:10px 12px;font-size:14px;font-weight:900;color:var(--blue);box-shadow:var(--shadow)}
.fvp .ic{color:var(--blue3)}
.fvnote{font-size:13px;color:var(--muted);margin:12px 0 0;line-height:1.7}
.hero-photo{position:relative;margin:0}
.hero-photo img{display:block;width:100%;height:auto;aspect-ratio:16/11;object-fit:cover;border-radius:24px;box-shadow:0 20px 50px rgba(0,34,93,.18)}
.credit{position:absolute;right:10px;bottom:10px;font-size:12px;color:#fff;background:rgba(0,0,0,.45);border-radius:6px;padding:1px 8px}

.sec{padding:68px 0}
.sec.alt{background:var(--bg)}
.sec.dark{background:linear-gradient(160deg,var(--blue) 0%,#0a3a8a 100%);color:#fff}
.sh{max-width:780px;margin:0 0 32px}
.sh.center{margin-left:auto;margin-right:auto;text-align:center}
.kicker{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:900;letter-spacing:.1em;color:var(--blue3);margin-bottom:10px}
.kicker:before{content:"";width:10px;height:10px;border-radius:3px;background:var(--yellow)}
.dark .kicker{color:var(--yellow)}
.sh h2{font-size:clamp(24px,4.6vw,34px);font-weight:900;color:var(--blue);margin:0 0 12px;text-wrap:balance}
.dark .sh h2{color:#fff}
.sh p{margin:0;color:var(--muted);font-size:clamp(15px,2vw,17px)}
.dark .sh p{color:rgba(255,255,255,.85)}
.note{font-size:13px;color:var(--muted);margin-top:16px;line-height:1.75}
.note.center{text-align:center}

.worries{list-style:none;margin:0;padding:0;display:grid;gap:12px}
@media(min-width:640px){.worries{grid-template-columns:repeat(2,1fr)}}
@media(min-width:960px){.worries{grid-template-columns:repeat(3,1fr)}}
.worry{background:#fff;border:1px solid var(--line);border-radius:18px;padding:18px;box-shadow:var(--shadow)}
.worry h3{display:flex;gap:10px;align-items:flex-start;font-size:16.5px;font-weight:900;color:var(--blue);margin-bottom:10px}
.worry h3 .wi{flex:none;width:36px;height:36px;border-radius:10px;display:grid;place-items:center;background:var(--bluebg);color:var(--blue3)}
.worry p{margin:0;display:flex;gap:8px;align-items:flex-start;font-size:14.5px;color:var(--muted);line-height:1.7;border-top:1px dashed var(--line);padding-top:10px}
.worry p .ic{width:18px;height:18px;color:var(--yellow2);margin-top:3px}

.sys{display:grid;gap:28px}
@media(min-width:960px){.sys{grid-template-columns:.9fr 1.1fr;align-items:start}}
.photo{position:relative;margin:0}
.photo img{display:block;width:100%;height:auto;aspect-ratio:16/11;object-fit:cover;border-radius:22px;box-shadow:var(--shadow)}
.steps{list-style:none;margin:0;padding:0;display:grid;gap:12px;counter-reset:s}
.step{display:grid;grid-template-columns:52px 1fr;gap:14px;align-items:start;background:#fff;border:1px solid var(--line);border-radius:18px;padding:16px;box-shadow:var(--shadow)}
.step .si{position:relative;width:52px;height:52px;border-radius:14px;display:grid;place-items:center;background:var(--bluebg);color:var(--blue3)}
.step .si .ic{width:26px;height:26px}
.step .no{position:absolute;right:-6px;top:-6px;width:22px;height:22px;border-radius:50%;background:var(--yellow);color:var(--blue);font-size:12px;font-weight:900;display:grid;place-items:center;line-height:1}
.step h3{font-size:17px;font-weight:900;color:var(--blue);margin-bottom:4px}
.step p{margin:0;font-size:14.5px;color:var(--muted);line-height:1.75}
.safe{display:grid;gap:10px;margin-top:18px}
@media(min-width:640px){.safe{grid-template-columns:1fr 1fr}}
.safe p{margin:0;display:flex;gap:10px;align-items:flex-start;background:var(--ybg);border:1px solid var(--yline);border-radius:14px;padding:12px 14px;font-size:14.5px;font-weight:700;line-height:1.65;color:#4a3600}
.safe .ic{color:var(--yellow2);margin-top:2px}

.flow{list-style:none;margin:0;padding:0;display:grid;gap:12px}
@media(min-width:960px){.flow{grid-template-columns:repeat(5,1fr)}}
.flow li{position:relative;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);border-radius:18px;padding:16px}
.flow .fn{display:inline-block;font-size:12px;font-weight:900;letter-spacing:.06em;color:var(--blue);background:var(--yellow);border-radius:6px;padding:1px 8px;margin-bottom:6px}
.flow h3{font-size:17px;font-weight:900;color:#fff;margin-bottom:4px}
.flow p{margin:0;font-size:14px;color:rgba(255,255,255,.85);line-height:1.7}

.needs-wrap{display:grid;gap:24px}
@media(min-width:960px){.needs-wrap{grid-template-columns:1.1fr .9fr;align-items:center}}
.needs{list-style:none;margin:0;padding:0;display:grid;gap:10px}
@media(min-width:560px){.needs{grid-template-columns:1fr 1fr}}
.needs li{display:flex;gap:12px;align-items:center;background:#fff;border:1px solid var(--line);border-radius:16px;padding:12px 14px;box-shadow:var(--shadow)}
.needs .ni{flex:none;width:42px;height:42px;border-radius:12px;display:grid;place-items:center;background:var(--ybg);color:#8a6400}
.needs b{display:block;font-size:16px;color:var(--blue)}
.needs span{display:block;font-size:13.5px;color:var(--muted);line-height:1.6}

.faq{max-width:820px;margin:0 auto;display:grid;gap:10px}
.faq details{background:#fff;border:1px solid var(--line);border-radius:16px;box-shadow:var(--shadow)}
.faq summary{list-style:none;cursor:pointer;display:flex;gap:10px;align-items:flex-start;padding:16px 18px;font-weight:900;color:var(--blue);font-size:16px;line-height:1.6}
.faq summary::-webkit-details-marker{display:none}
.faq summary:before{content:"Q";flex:none;width:26px;height:26px;border-radius:8px;background:var(--blue);color:var(--yellow);display:grid;place-items:center;font-size:14px}
.faq details p{margin:0;padding:0 18px 16px 54px;font-size:15px;color:var(--muted);line-height:1.8}

.formwrap{display:grid;gap:28px}
@media(min-width:960px){.formwrap{grid-template-columns:.85fr 1.15fr;align-items:start}}
.form{background:#fff;color:var(--ink);border-radius:22px;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,.25)}
@media(min-width:600px){.form{padding:28px}}
.mocknote{display:flex;gap:10px;align-items:flex-start;background:var(--ybg);border:1px solid var(--yline);border-radius:14px;padding:12px 14px;font-size:14px;line-height:1.65;margin-bottom:18px;color:#4a3600}
.mocknote .ic{color:var(--yellow2);margin-top:2px}
.fg{display:grid;gap:14px}
@media(min-width:600px){.fg.two{grid-template-columns:1fr 1fr}}
.fld label{display:block;font-size:14px;font-weight:900;margin-bottom:6px;color:var(--blue)}
.fld input,.fld select,.fld textarea{width:100%;font:inherit;font-size:16px;border:1.5px solid var(--line);border-radius:12px;padding:11px 12px;background:#fff;color:var(--ink)}
.fld textarea{min-height:96px;resize:vertical}
.fld input:focus,.fld select:focus,.fld textarea:focus{outline:none;border-color:var(--blue3);box-shadow:0 0 0 3px rgba(20,80,184,.15)}
.rq{display:inline-block;margin-left:6px;font-size:12px;font-weight:900;color:#fff;background:var(--blue3);border-radius:6px;padding:0 6px;vertical-align:1px}
.submit{width:100%;margin-top:18px}
.tiny{font-size:12.5px;color:var(--muted);margin:10px 0 0;text-align:center}
.side h3{font-size:18px;font-weight:900;color:#fff;margin:0 0 10px}
.side ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.side li{display:flex;gap:8px;align-items:flex-start;font-size:15px;color:rgba(255,255,255,.9);line-height:1.7}
.side li .ic{color:var(--yellow);margin-top:3px}

.ft{background:#0a1838;color:rgba(255,255,255,.8);padding:28px 0;font-size:13px}
.ft .wrap{display:grid;gap:8px}
.ft p{margin:0}

.sticky{position:fixed;left:0;right:0;bottom:0;z-index:30;padding:10px 14px calc(10px + env(safe-area-inset-bottom));background:rgba(255,255,255,.96);border-top:1px solid var(--line);transform:translateY(110%);transition:transform .25s}
.sticky.show{transform:none}
.sticky .btn{width:100%;padding:13px 16px;font-size:16px}
@media(min-width:900px){.sticky{display:none}}

.modal{position:fixed;inset:0;z-index:50;display:none;align-items:center;justify-content:center;background:rgba(0,20,60,.55);padding:20px}
.modal.open{display:flex}
.modal .box{position:relative;background:#fff;border-radius:22px;padding:28px 22px 22px;max-width:420px;width:100%;text-align:center}
.modal .x{position:absolute;right:10px;top:10px;border:0;background:none;cursor:pointer;color:var(--muted);padding:6px}
.modal .big{width:56px;height:56px;border-radius:50%;margin:0 auto 10px;display:grid;place-items:center;background:var(--ybg);color:var(--yellow2)}
.modal .big .ic{width:28px;height:28px}
.modal h3{font-size:19px;font-weight:900;color:var(--blue);margin-bottom:8px}
.modal p{font-size:14.5px;color:var(--muted);margin:0 0 18px}

.rv{opacity:0;transform:translateY(14px);transition:opacity .5s,transform .5s}
.rv.in{opacity:1;transform:none}
@media(prefers-reduced-motion:reduce){.rv{opacity:1;transform:none;transition:none}html{scroll-behavior:auto}}
`;

const script = `
(function(){
  var els=document.querySelectorAll('.rv');
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}});},{rootMargin:'0px 0px -8% 0px'});
    els.forEach(function(el){io.observe(el);});
  }else{els.forEach(function(el){el.classList.add('in');});}

  // 追従CTA：FVを過ぎたら表示、フォーム表示中は隠す
  var sticky=document.getElementById('sticky');
  var hero=document.getElementById('top');
  var form=document.getElementById('form');
  function upd(){
    var h=hero.getBoundingClientRect().bottom;
    var a=form.getBoundingClientRect();
    var inForm=a.top<window.innerHeight*0.85 && a.bottom>0;
    sticky.classList.toggle('show', h<0 && !inForm);
  }
  window.addEventListener('scroll',upd,{passive:true});
  window.addEventListener('resize',upd);
  upd();

  // モック送信：どこにも送らず、入力内容も保存しない
  var modal=document.getElementById('mockModal');
  var f=document.getElementById('mockForm');
  function openModal(){modal.classList.add('open');var b=modal.querySelector('.btn');if(b){b.focus();}}
  function closeModal(){modal.classList.remove('open');}
  document.getElementById('mockSubmit').addEventListener('click',function(){f.reset();openModal();});
  f.addEventListener('submit',function(e){e.preventDefault();f.reset();openModal();});
  modal.querySelectorAll('[data-close]').forEach(function(b){b.addEventListener('click',closeModal);});
  modal.addEventListener('click',function(e){if(e.target===modal){closeModal();}});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){closeModal();}});
})();
`;

const cta = () =>
  `<div class="cta-row"><a class="btn btn-y btn-lg" href="#form">${ic('car')}査定を相談する</a><a class="btn btn-o btn-lg" href="#system">${ic('help')}仕組みを見る</a></div>`;
const targets = `<li class="lb">こんな方へ</li>` + TARGETS.map((t) => `<li class="t">${t}</li>`).join('');
const fvPoints = FV_POINTS.map((p) => `<li>${ic(p.icon)}<span>${p.t}</span></li>`).join('');
const worries = WORRIES.map(
  (w) => `<li class="worry rv"><h3><span class="wi">${ic(w.icon)}</span><span>${w.t}</span></h3><p>${ic('check')}<span>${w.a}</span></p></li>`,
).join('');
const system = SYSTEM.map(
  (s, i) => `<li class="step rv"><span class="si">${ic(s.icon)}<span class="no">${i + 1}</span></span><div><h3>${s.t}</h3><p>${s.b}</p></div></li>`,
).join('');
const flow = FLOW.map((s, i) => `<li class="rv"><span class="fn">STEP ${i + 1}</span><h3>${s.t}</h3><p>${s.b}</p></li>`).join('');
const needs = NEEDS.map((n) => `<li><span class="ni">${ic(n.icon)}</span><div><b>${n.t}</b><span>${n.b}</span></div></li>`).join('');
const faq = FAQ.map((f, i) => `<details${i === 0 ? ' open' : ''}><summary>${f.q}</summary><p>${f.a}</p></details>`).join('');

export const BUYMO_AD_LP_MOCK_HTML = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow, noarchive, nosnippet">
<meta name="googlebot" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#00225D">
<title>【モック】バイモ 車の売却・査定のご相談</title>
<meta name="description" content="確認用モック（非公開）。外部の広告案件の受け皿となる、車の売却・査定相談の広告LP。">
<link rel="icon" href="/favicon.ico">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;900&display=swap">
<style>${css}</style>
</head>
<body>

<div class="mockbar" role="note"><b>確認用モック</b>（非公開・検索対象外）｜外部の広告案件の受け皿となる広告LPの確認用です。フォームは送信されません。</div>

<header class="hd">
  <div class="wrap">
    <a class="brand" href="#top" aria-label="バイモ トップへ"><img src="/brand/buymo-logo.png" alt="BUYMO" width="58" height="30"><span>車の査定相談</span></a>
    <a class="btn btn-y btn-sm" href="#form">査定を相談する</a>
  </div>
</header>

<main>
<section class="hero" id="top" data-part="fv" aria-labelledby="hero-h">
  <div class="wrap">
    <div class="hero-txt">
      <span class="eyebrow">車の売却・査定のご相談</span>
      <ul class="targets" aria-label="対象">${targets}</ul>
      <h1 id="hero-h"><span class="ib">車を売るか迷ったら、</span><span class="ib"><em>まずは査定の相談から。</em></span></h1>
      <p class="lead">写真と車の情報を送るところから、相談を始められます。専用のシステムで相場を確認し、根拠を示しながら査定額をご説明します。</p>
      <ul class="fvp">${fvPoints}</ul>
      ${cta()}
      <p class="fvnote">※査定額は、車両の状態や相場によって変わります。最終的な確認は担当者が行います。</p>
    </div>
    <figure class="hero-photo">
      <img src="/images/buymo/sell-card.webp" alt="白い車の横で、お客さまにタブレットを見せながら説明するスタッフ（イメージ）" width="1448" height="998" fetchpriority="high" decoding="async">
      <figcaption class="credit">写真はイメージです</figcaption>
    </figure>
  </div>
</section>

<section class="sec alt" id="worries" aria-labelledby="worries-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">こんな不安はありませんか？</span>
      <h2 id="worries-h"><span class="ib">車を売りたい。でも、</span><span class="ib">分からないことが多い。</span></h2>
      <p>はじめて車を売るときは、査定の決まり方や手続きが気になるものです。</p>
    </div>
    <ul class="worries">${worries}</ul>
  </div>
</section>

<section class="sec" id="system" aria-labelledby="system-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">BUYMOの仕組み</span>
      <h2 id="system-h"><span class="ib">相場を確認して、</span><span class="ib">根拠を示しながら査定</span></h2>
      <p>お問い合わせは、担当の加盟店への相談・査定につながります。専用のシステムと本部との確認で、査定額の根拠を大切にしています。</p>
    </div>
    <div class="sys">
      <figure class="photo">
        <img src="/images/kaitori/blog/takaku-uru-consult.webp" alt="スマートフォンの画面を一緒に見ながら話す3人（イメージ）" width="1264" height="848" loading="lazy" decoding="async">
        <figcaption class="credit">写真はイメージです</figcaption>
      </figure>
      <div>
        <ol class="steps">${system}</ol>
        <div class="safe">
          <p>${ic('alert')}<span>査定額は、車両の状態や相場によって変わります。</span></p>
          <p>${ic('users')}<span>AIは手間を減らすために使い、最終的な確認は人が行います。</span></p>
        </div>
      </div>
    </div>
  </div>
</section>

<section class="sec dark" id="flow" aria-labelledby="flow-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">ご相談の流れ</span>
      <h2 id="flow-h"><span class="ib">問い合わせから、</span><span class="ib">引き渡し・入金まで</span></h2>
      <p>査定と説明を聞いたうえで、ご納得いただけた場合に契約へ進みます。</p>
    </div>
    <ol class="flow">${flow}</ol>
  </div>
</section>

<section class="sec alt" id="prepare" aria-labelledby="prepare-h">
  <div class="wrap needs-wrap">
    <div>
      <div class="sh">
        <span class="kicker">ご用意いただく情報</span>
        <h2 id="prepare-h"><span class="ib">相談の前に、</span><span class="ib">手元にあるとスムーズです</span></h2>
        <p>車種・年式・走行距離・車両の状態・写真などをご用意ください。分からない項目があっても、相談はできます。</p>
      </div>
      <ul class="needs">${needs}</ul>
    </div>
    <figure class="photo">
      <img src="/images/buymo/buy-minivan.webp" alt="住宅の前に停まるシルバーのミニバン（イメージ）" width="1448" height="1086" loading="lazy" decoding="async">
      <figcaption class="credit">写真はイメージです</figcaption>
    </figure>
  </div>
</section>

<section class="sec" id="faq" aria-labelledby="faq-h">
  <div class="wrap">
    <div class="sh center">
      <span class="kicker">よくある質問</span>
      <h2 id="faq-h">よくある質問</h2>
    </div>
    <div class="faq">${faq}</div>
  </div>
</section>

<section class="sec dark" id="form" aria-labelledby="form-h">
  <div class="wrap formwrap">
    <div class="side">
      <div class="sh">
        <span class="kicker">査定のご相談</span>
        <h2 id="form-h"><span class="ib">車の情報を送って、</span><span class="ib">査定を相談する</span></h2>
        <p>内容を確認し、担当の加盟店からご連絡します。</p>
      </div>
      <h3>送信の前に</h3>
      <ul>
        <li>${ic('check')}<span>査定額は、車両の状態や相場によって変わります。</span></li>
        <li>${ic('check')}<span>査定と説明を聞いたうえで、ご納得いただけた場合に契約へ進みます。</span></li>
        <li>${ic('check')}<span>対応できるエリアは、お住まいのエリアをうかがって確認します。</span></li>
      </ul>
    </div>

    <form class="form" id="mockForm" novalidate autocomplete="off" aria-describedby="mockNote">
      <div class="mocknote" id="mockNote">${ic('alert')}<div><b>モックのため送信されません。</b>入力内容はどこにも送られず、保存もされません。</div></div>
      <div class="fg two">
        <div class="fld"><label for="a-model">車種<span class="rq">必須</span></label><input id="a-model" type="text" placeholder="例）メーカー名・車名" autocomplete="off"></div>
        <div class="fld"><label for="a-year">年式<span class="rq">必須</span></label><input id="a-year" type="text" placeholder="例）初度登録の年" autocomplete="off"></div>
        <div class="fld"><label for="a-km">走行距離<span class="rq">必須</span></label><input id="a-km" type="text" inputmode="numeric" placeholder="例）メーターの表示（km）" autocomplete="off"></div>
        <div class="fld"><label for="a-area">お住まいのエリア<span class="rq">必須</span></label><input id="a-area" type="text" placeholder="例）都道府県・市区町村" autocomplete="off"></div>
        <div class="fld"><label for="a-contact">連絡先（電話番号またはメール）<span class="rq">必須</span></label><input id="a-contact" type="text" placeholder="例）090-0000-0000" autocomplete="off"></div>
        <div class="fld"><label for="a-want">希望内容<span class="rq">必須</span></label>
          <select id="a-want"><option>選択してください</option><option>売却を考えている</option><option>査定額を知りたい</option><option>まずは相談したい</option><option>その他</option></select>
        </div>
      </div>
      <div class="fg" style="margin-top:14px">
        <div class="fld"><label for="a-msg">車両の状態・ご質問（任意）</label><textarea id="a-msg" placeholder="例）キズ・へこみ、修理歴、気になるところなど" autocomplete="off"></textarea></div>
      </div>
      <button type="button" class="btn btn-y btn-lg submit" id="mockSubmit">${ic('arrow')}<span>査定を相談する（モック）</span></button>
      <p class="tiny">※確認用モックです。ボタンを押しても送信されません。</p>
    </form>
  </div>
</section>
</main>

<footer class="ft">
  <div class="wrap">
    <p>バイモ 車の売却・査定のご相談（確認用モック・非公開）</p>
    <p>外部の広告案件の受け皿となる広告LPのモックです。掲出先・条件は確認中のため、このページには記載していません。</p>
  </div>
</footer>

<div class="sticky" id="sticky" aria-label="査定の相談">
  <a class="btn btn-y" href="#form">${ic('car')}査定を相談する</a>
</div>

<div class="modal" id="mockModal" role="dialog" aria-modal="true" aria-labelledby="mm-h">
  <div class="box">
    <button type="button" class="x" data-close aria-label="閉じる">${ic('close')}</button>
    <div class="big">${ic('alert')}</div>
    <h3 id="mm-h">これは確認用モックです</h3>
    <p>実際の送信は行われません。入力内容はどこにも送られず、保存もされていません（入力欄は空に戻しました）。</p>
    <button type="button" class="btn btn-b btn-lg" data-close style="width:100%">閉じる</button>
  </div>
</div>

<script>${script}</script>
</body>
</html>`;
